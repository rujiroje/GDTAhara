import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Alert,
  Badge,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import CollectionsIcon from '@mui/icons-material/Collections';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DeleteIcon from '@mui/icons-material/Delete';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import TimelineIcon from '@mui/icons-material/Timeline';
import {
  getSetupTimeLogs,
  getSetupActivityCodes,
  startTimeLog,
  endTimeLog,
  deleteTimeLog,
  endAllTimeLogs,
  completeSetup,
  getMoldsForSetup,
  getCurrentMoldForJob,
  getSetupJobPhotos,
  uploadSetupJobPhoto,
  deleteSetupJobPhoto,
  updateTimeLogDescription,
  requestSetupQaInspection,
  getSetupQaInspectionForJob,
  getAllSetupQaInspectionsForJob,
  getStepPhotoUrl,
} from '../../api/phase1Api';

// ── Gantt chart (SVG) ─────────────────────────────────────────────────────────

const GanttChart = ({ timeLogs }) => {
  const ended = timeLogs.filter(l => l.endTime);
  if (!ended.length) return null;

  const toMs = (iso) => new Date(iso).getTime();
  const nowMs = Date.now();

  const allMs = timeLogs.flatMap(l => [
    toMs(l.startTime),
    l.endTime ? toMs(l.endTime) : nowMs,
  ]);
  const minMs = Math.min(...allMs);
  const maxMs = Math.max(...allMs);
  const spanMs = maxMs - minMs || 1;

  const ROW = 26;
  const LABEL = 56;
  const W = 480;
  const H = timeLogs.length * ROW + 28;

  const pct = (ms) => ((ms - minMs) / spanMs) * W;

  const fmt = (iso) =>
    new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

  const tickCount = Math.min(6, Math.ceil(spanMs / 60000));
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) =>
    minMs + (spanMs * i) / tickCount
  );

  return (
    <Box sx={{ overflowX: 'auto', mt: 1 }}>
      <svg width={LABEL + W + 4} height={H} style={{ display: 'block' }}>
        {/* Tick marks */}
        {ticks.map((t, i) => (
          <g key={i}>
            <line
              x1={LABEL + pct(t)} y1={0}
              x2={LABEL + pct(t)} y2={H - 16}
              stroke="#e0e0e0" strokeWidth={1}
            />
            <text
              x={LABEL + pct(t)} y={H - 4}
              fontSize={9} textAnchor="middle" fill="#999"
            >
              {fmt(t)}
            </text>
          </g>
        ))}

        {/* Log bars */}
        {timeLogs.map((log, i) => {
          const x1 = pct(toMs(log.startTime));
          const x2 = pct(log.endTime ? toMs(log.endTime) : nowMs);
          const barW = Math.max(x2 - x1, 6);
          const y = i * ROW + 4;
          const isRunning = !log.endTime;

          return (
            <g key={log.id}>
              <text x={LABEL - 4} y={y + 16} fontSize={11} textAnchor="end"
                fontWeight={700} fill={log.colorHex || '#607D8B'}>
                {log.activityCode}
              </text>
              <rect
                x={LABEL + x1} y={y}
                width={barW} height={ROW - 6}
                fill={log.colorHex || '#607D8B'}
                opacity={isRunning ? 0.6 : 0.85}
                rx={3}
              />
              {barW > 28 && (
                <text
                  x={LABEL + x1 + barW / 2} y={y + 13}
                  fontSize={9} textAnchor="middle" fill="#fff"
                >
                  {isRunning ? '▶' : `${log.durationMin}m`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </Box>
  );
};

// ── Main dialog ───────────────────────────────────────────────────────────────

const SetupTimeLogDialog = ({ job, open, onClose, onCompleted }) => {
  const [timeLogs, setTimeLogs] = useState([]);
  const [activityCodes, setActivityCodes] = useState([]);
  const [selectedCodeId, setSelectedCodeId] = useState('');
  const [description, setDescription] = useState('');
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [adding, setAdding] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [endingAll, setEndingAll] = useState(false);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [moldCodeFrom, setMoldCodeFrom] = useState('');
  const [moldCodeTo, setMoldCodeTo] = useState('');
  const [availableMolds, setAvailableMolds] = useState([]);
  const [moldSelectForActivity, setMoldSelectForActivity] = useState(false);
  const [pendingMoldCode, setPendingMoldCode] = useState('');
  const [photos, setPhotos] = useState([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [activityNotes, setActivityNotes] = useState({});
  const [qaInspection, setQaInspection] = useState(null); // latest PENDING or most recent — for polling
  const [qaInspectionMap, setQaInspectionMap] = useState({}); // timeLogId → inspection — for display per row
  const [qaNotification, setQaNotification] = useState(null); // { message, severity }

  const cameraInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const prevJobIdRef = useRef(null);
  const activeTimeLogIdRef = useRef(null);
  const prevQaStatusRef = useRef(null);
  const [expandedPhotoLogId, setExpandedPhotoLogId] = useState(null);
  const [expandedQaLogId, setExpandedQaLogId] = useState(null);
  const [photoMenuAnchor, setPhotoMenuAnchor] = useState(null);

  const running = timeLogs.filter(l => !l.endTime);
  const finished = timeLogs.filter(l => l.endTime);
  const totalMin = finished.reduce((s, l) => s + (l.durationMin || 0), 0);

  const load = useCallback(async () => {
    if (!job) return;
    setLoadingLogs(true);
    try {
      const [logs, codes] = await Promise.all([
        getSetupTimeLogs(job.id),
        getSetupActivityCodes(),
      ]);
      setTimeLogs(logs);
      setActivityCodes(codes);
      if (!selectedCodeId && codes.length) setSelectedCodeId(codes[0].id);
      setActivityNotes(prev => {
        const next = { ...prev };
        logs.forEach(l => { if (!(l.id in next)) next[l.id] = l.description || ''; });
        return next;
      });
    } catch (err) {
      setError(`โหลดข้อมูลไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setLoadingLogs(false);
    }
  }, [job, selectedCodeId]);

  useEffect(() => {
    if (open && job) {
      const isNewJob = prevJobIdRef.current !== job.id;
      prevJobIdRef.current = job.id;
      setError('');
      if (isNewJob) {
        setNotes(job.notes || '');
        setMoldCodeTo(job.plannedMoldCode || '');
        setPhotos([]);
        setQaInspection(null);
        setQaInspectionMap({});
        setQaNotification(null);
        prevQaStatusRef.current = null;
        getSetupJobPhotos(job.id)
          .then(list => setPhotos(list.map(p => ({
            id: p.id, filename: p.filename, serverUrl: p.url, previewUrl: p.url,
            timeLogId: p.timeLogId ?? null,
            qaInspectionId: p.qaInspectionId ?? null,
          }))))
          .catch(() => {});
      }
      // Load all inspections for display (per-row correct data)
      getAllSetupQaInspectionsForJob(job.id).then(setQaInspectionMap).catch(() => {});
      // Always fetch latest QA inspection on every open — catch status change while dialog was closed
      const prevQaStatus = isNewJob ? null : qaInspection?.status;
      getSetupQaInspectionForJob(job.id).then(newInsp => {
        setQaInspection(newInsp);
        if (prevQaStatus === 'PENDING' && newInsp && newInsp.status !== 'PENDING') {
          if (newInsp.status === 'PASS') {
            setQaNotification({ message: '✅ QA ตรวจผ่านแล้ว — Activity Q ถูกปิดอัตโนมัติ', severity: 'success' });
          } else {
            const reasons = Array.isArray(newInsp.failReasons) ? newInsp.failReasons.join(', ') : '';
            setQaNotification({ message: `❌ QA ไม่ผ่าน${reasons ? ': ' + reasons : ''}`, severity: 'error' });
          }
        }
      }).catch(() => {});
      load();
      getMoldsForSetup(job.machineType, job.toProductId)
        .then(molds => (Array.isArray(molds) && molds.length > 0)
          ? molds
          : getMoldsForSetup(job.machineType, null))
        .then(molds => (Array.isArray(molds) && molds.length > 0)
          ? molds
          : getMoldsForSetup(null, null))
        .then(setAvailableMolds)
        .catch(() => setAvailableMolds([]));
      getCurrentMoldForJob(job.id).then(res => setMoldCodeFrom(res?.moldCode || '')).catch(() => setMoldCodeFrom(''));
  }
}, [open, job]);

  // Polling: re-check QA status every 15s while PENDING
  useEffect(() => {
    if (!open || !job || qaInspection?.status !== 'PENDING') return;
    const interval = setInterval(async () => {
      try {
        const updated = await getSetupQaInspectionForJob(job.id);
        if (updated && updated.status !== 'PENDING') {
          setQaInspection(updated);
          if (updated.timeLogId) {
            setQaInspectionMap(prev => ({ ...prev, [updated.timeLogId]: updated }));
          }
          // Show notification immediately — independent of load()
          if (updated.status === 'PASS') {
            setQaNotification({ message: '✅ QA ตรวจผ่านแล้ว — Activity Q ถูกปิดอัตโนมัติ', severity: 'success' });
          } else {
            const reasons = Array.isArray(updated.failReasons) ? updated.failReasons.join(', ') : '';
            setQaNotification({ message: `❌ QA ไม่ผ่าน${reasons ? ': ' + reasons : ''}`, severity: 'error' });
          }
          load().catch(() => {}); // reload time logs independently
        }
      } catch { /* ignore */ }
    }, 15000);
    return () => clearInterval(interval);
  }, [open, job, qaInspection?.status]);

  const handleAdd = async () => {
    if (!selectedCodeId) { setError('กรุณาเลือก Activity Code'); return; }

    const selectedCode = activityCodes.find(c => String(c.id) === String(selectedCodeId));
    if (selectedCode?.code === 'M') {
      setPendingMoldCode(moldCodeTo || '');
      setMoldSelectForActivity(true);
      return;
    }

    setAdding(true); setError('');
    try {
      const newLog = await startTimeLog(job.id, selectedCodeId, description);
      setDescription('');
      await load();
      if (selectedCode?.code === 'Q') {
        prevQaStatusRef.current = null;
        requestSetupQaInspection(job.id, newLog?.id ?? null).then(setQaInspection).catch(() => {});
      }
    } catch (err) {
      setError(`เริ่ม Activity ไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmMoldForActivity = async () => {
    if (!pendingMoldCode) return;
    setMoldCodeTo(pendingMoldCode);
    setMoldSelectForActivity(false);
    setAdding(true); setError('');
    try {
      await startTimeLog(job.id, selectedCodeId, description);
      setDescription('');
      await load();
    } catch (err) {
      setError(`เริ่ม Activity ไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setAdding(false);
    }
  };

  const handleEnd = async (logId) => {
    setError('');
    try {
      await endTimeLog(job.id, logId);
      await load();
    } catch (err) {
      setError(`จบ Activity ไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    }
  };

  const photosForLog = (logId) => photos.filter(p => String(p.timeLogId) === String(logId));

  const qaPhotosForInspection = (inspId) =>
    inspId == null ? [] : photos.filter(p => p.qaInspectionId != null && String(p.qaInspectionId) === String(inspId));

  // Always use blob URL for in-session uploads; fall back to proper server URL otherwise
  const photoSrc = (p) =>
    p.previewUrl && p.previewUrl.startsWith('blob:') ? p.previewUrl : getStepPhotoUrl(p.filename);

  const handleActivityCamera = (logId, event) => {
    activeTimeLogIdRef.current = logId;
    setPhotoMenuAnchor(event.currentTarget);
  };

  const handlePhotoMenuClose = () => setPhotoMenuAnchor(null);

  const handleOpenCamera = () => {
    handlePhotoMenuClose();
    cameraInputRef.current?.click();
  };

  const handleOpenGallery = () => {
    handlePhotoMenuClose();
    fileInputRef.current?.click();
  };

  const handleSaveActivityNote = async (logId, note) => {
    try {
      await updateTimeLogDescription(job.id, logId, note);
    } catch {
      // ไม่แสดง error ถ้า save ไม่สำเร็จ — ค่าในหน้าจอยังคงอยู่
    }
  };

  const handlePhotoSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const timeLogId = activeTimeLogIdRef.current;
    setUploadingPhoto(true);
    setError('');
    try {
      for (const file of files) {
        const result = await uploadSetupJobPhoto(job.id, file, timeLogId);
        const previewUrl = URL.createObjectURL(file);
        setPhotos(prev => [...prev, {
          id: result.id, filename: result.filename, serverUrl: result.url, previewUrl,
          timeLogId: result.timeLogId ?? timeLogId,
        }]);
      }
    } catch (err) {
      setError(`อัปโหลดรูปไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const removePhoto = async (photoId) => {
    try {
      await deleteSetupJobPhoto(job.id, photoId);
    } catch {
      // ถ้า server ลบไม่ได้ ก็ยังลบออกจาก UI ให้
    }
    setPhotos(prev => prev.filter(p => p.id !== photoId));
  };

  const handleDelete = async (logId) => {
    setError('');
    try {
      await deleteTimeLog(job.id, logId);
      await load();
    } catch (err) {
      setError(`ลบไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    }
  };

  const handleEndAll = async () => {
    // Block if Activity Q is still waiting for QA
    const hasQPending = running.some(l => l.activityCode === 'Q') && qaInspection?.status === 'PENDING';
    if (hasQPending) {
      setError('มี Activity Q รอ QA ตรวจสอบอยู่ — ระบบจะปิดให้อัตโนมัติเมื่อ QA ตอบกลับ');
      return;
    }
    setEndingAll(true); setError('');
    try {
      const logs = await endAllTimeLogs(job.id);
      setTimeLogs(logs);
    } catch (err) {
      setError(`จบทั้งหมดไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setEndingAll(false);
    }
  };

  const handleComplete = async () => {
    if (running.length > 0) {
      setError('ยังมี Activity ที่กำลังทำอยู่ — กรุณากด "จบ" หรือ "จบทั้งหมด" ก่อน');
      return;
    }
    const hasQ = finished.some(l => l.activityCode === 'Q');
    if (!hasQ) {
      setError('กรุณาบันทึก Activity Q (ตรวจคุณภาพ / FPI) ให้เสร็จก่อน จึงจะกด Setup เสร็จสิ้นได้');
      return;
    }
    // Latest Q inspection must be PASS
    const qLogs = finished.filter(l => l.activityCode === 'Q');
    const latestQ = qLogs[qLogs.length - 1];
    const latestQInsp = latestQ ? qaInspectionMap[latestQ.id] : null;
    if (latestQInsp?.status === 'PENDING') {
      setError('รอ QA ตรวจสอบ Activity Q ล่าสุด — ยังไม่สามารถกด Setup เสร็จสิ้นได้');
      return;
    }
    if (latestQInsp?.status === 'ACCEPTED') {
      setError('QA กำลังตรวจสอบอยู่ — กรุณารอให้ QA บันทึกผลก่อน จึงจะกด Setup เสร็จสิ้นได้');
      return;
    }
    if (latestQInsp?.status === 'FAIL') {
      setError('QA ล่าสุดไม่ผ่าน — กรุณาแก้ไขปัญหาแล้วทำ Activity Q ใหม่จนผ่านก่อน จึงจะกด Setup เสร็จสิ้นได้');
      return;
    }
    const hasMoldActivity = finished.some(l => l.activityCode === 'M');
    if (hasMoldActivity && !moldCodeTo) {
      setError('กรุณาเลือก Mold ใหม่ที่จะติดตั้ง (Mold To) ก่อนบันทึก Setup เสร็จสิ้น');
      return;
    }
    setCompleting(true); setError('');
    try {
      await completeSetup(job.id, {
        moldChanged: hasMoldActivity,
        moldCodeFrom: hasMoldActivity ? moldCodeFrom : '',
        moldCodeTo: hasMoldActivity ? moldCodeTo : '',
        tempAdjusted: finished.some(l => l.activityCode === 'A'),
        cycleAdjusted: finished.some(l => l.activityCode === 'C'),
        blowPinAligned: false,
        fpiPassed: true,
        notes,
      });
      onCompleted?.();
      onClose();
    } catch (err) {
      setError(`บันทึกเสร็จสิ้นไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setCompleting(false);
    }
  };

  const fmtTime = (iso) =>
    iso ? new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '—';

  const codeChip = (log) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: log.colorHex || '#ccc', flexShrink: 0 }} />
      <Typography variant="body2" fontWeight={700}>{log.activityCode}</Typography>
    </Box>
  );

  return (
    <>
    <Dialog open={open} onClose={() => !completing && onClose()} fullWidth maxWidth="md">
      <DialogTitle sx={{ pb: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TimelineIcon color="primary" />
          <Box>
            <Typography variant="h6" component="span">
              {job?.machineName || `Machine ${job?.machineId}`}
              {job?.machineType && (
                <Chip label={job.machineType} size="small" sx={{ ml: 1, fontSize: '0.7rem' }} />
              )}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {job?.fromProductCode || '—'} → {job?.toProductCode || '—'}
              {totalMin > 0 && (
                <Typography component="span" sx={{ ml: 2 }} color="success.main">
                  รวม {totalMin} นาที
                </Typography>
              )}
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent dividers sx={{ p: { xs: 1.5, sm: 2 } }}>
        {error && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError('')}>{error}</Alert>}

        {/* ── Quick-add form ──────────────────────────────────────────────── */}
        <Box sx={{
          p: 1.5, mb: 2, borderRadius: 1,
          bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider',
        }}>
          <Typography variant="subtitle2" gutterBottom>เพิ่ม Activity</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="flex-start">
            <FormControl size="small" sx={{ minWidth: 200, flexShrink: 0 }}>
              <InputLabel>Activity Code *</InputLabel>
              <Select
                value={selectedCodeId}
                label="Activity Code *"
                onChange={(e) => setSelectedCodeId(e.target.value)}
              >
                {activityCodes.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c.colorHex, flexShrink: 0 }} />
                      <strong>{c.code}</strong>&nbsp;—&nbsp;{c.descriptionTh}
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              placeholder="หมายเหตุ (ถ้ามี)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              sx={{ flex: 1 }}
            />
            <Button
              variant="contained"
              size="small"
              startIcon={adding ? <CircularProgress size={14} color="inherit" /> : <PlayArrowIcon />}
              onClick={handleAdd}
              disabled={adding || !selectedCodeId}
              sx={{ flexShrink: 0 }}
            >
              เริ่มจับเวลา
            </Button>
          </Stack>
        </Box>

        {loadingLogs ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {/* ── Running entries ──────────────────────────────────────── */}
            {running.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <Chip
                    icon={<AccessTimeIcon />}
                    label={`กำลังทำ ${running.length} Activity`}
                    color="warning" size="small"
                  />
                  <Button
                    size="small" variant="outlined" color="warning"
                    startIcon={endingAll ? <CircularProgress size={12} /> : <StopIcon />}
                    onClick={handleEndAll} disabled={endingAll}
                  >
                    จบทั้งหมด
                  </Button>
                </Box>
                {running.map((log) => (
                  <Box key={log.id} sx={{
                    display: 'flex', flexDirection: 'column', mb: 0.5,
                    borderRadius: 1,
                    border: '1px solid', borderColor: 'warning.light',
                    bgcolor: 'rgba(237, 108, 2, 0.08)',
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1 }}>
                      {codeChip(log)}
                      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                        {log.activityDescTh}
                        {log.description && ` — ${log.description}`}
                      </Typography>
                      {log.activityCode === 'Q' && qaInspectionMap[log.id] && (
                        <Chip
                          size="small"
                          label={
                            qaInspectionMap[log.id].status === 'ACCEPTED' ? 'QA: กำลังตรวจ' :
                            qaInspectionMap[log.id].status === 'PASS' ? 'QA: ผ่าน ✓' :
                            qaInspectionMap[log.id].status === 'FAIL' ? 'QA: ไม่ผ่าน ✗' : 'QA: รอตรวจ'
                          }
                          color={
                            qaInspectionMap[log.id].status === 'PASS' ? 'success' :
                            qaInspectionMap[log.id].status === 'FAIL' ? 'error' :
                            qaInspectionMap[log.id].status === 'ACCEPTED' ? 'info' : 'warning'
                          }
                          sx={{ mr: 0.5 }}
                        />
                      )}
                      <Typography variant="caption" color="text.secondary">
                        เริ่ม {fmtTime(log.startTime)}
                      </Typography>
                      <Tooltip title="แนบรูปถ่ายให้ Activity นี้">
                        <Badge badgeContent={photosForLog(log.id).length || null} color="primary">
                          <IconButton size="small" color="primary"
                            onClick={(e) => handleActivityCamera(log.id, e)} disabled={uploadingPhoto}>
                            <CameraAltIcon fontSize="small" />
                          </IconButton>
                        </Badge>
                      </Tooltip>
                      <Tooltip title={
                        log.activityCode === 'Q' && qaInspection?.status === 'PENDING'
                          ? 'รอ QA ตรวจสอบ — ระบบจะปิดอัตโนมัติเมื่อ QA ตอบกลับ'
                          : 'จบ Activity นี้'
                      }>
                        <span>
                          <IconButton size="small" color="success"
                            onClick={() => handleEnd(log.id)}
                            disabled={log.activityCode === 'Q' && qaInspection?.status === 'PENDING'}>
                            <StopIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title={
                        log.activityCode === 'Q'
                          ? 'ไม่สามารถลบ Activity Q ได้ — ต้องมีบันทึกไว้เสมอ'
                          : 'ลบ'
                      }>
                        <span>
                          <IconButton size="small" color="error"
                            onClick={() => handleDelete(log.id)}
                            disabled={log.activityCode === 'Q'}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                    {/* Notes field for this activity */}
                    <Box sx={{ px: 1, pb: 0.5 }}>
                      <TextField
                        size="small" fullWidth
                        placeholder="หมายเหตุกิจกรรมนี้…"
                        value={activityNotes[log.id] || ''}
                        onChange={(e) => setActivityNotes(prev => ({ ...prev, [log.id]: e.target.value }))}
                        onBlur={(e) => handleSaveActivityNote(log.id, e.target.value)}
                        inputProps={{ style: { fontSize: '0.78rem', padding: '4px 8px' } }}
                      />
                    </Box>
                    {photosForLog(log.id).length > 0 && (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, px: 1, pb: 1 }}>
                        {photosForLog(log.id).map(p => (
                          <Box key={p.id ?? p.filename} sx={{ position: 'relative', width: 52, height: 52 }}>
                            <Box component="img" src={photoSrc(p)} alt="photo"
                              sx={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 1,
                                border: '1px solid', borderColor: 'primary.light' }} />
                            <IconButton size="small" color="error"
                              sx={{ position: 'absolute', top: -6, right: -6, bgcolor: 'background.paper', p: 0.2 }}
                              onClick={() => removePhoto(p.id)}>
                              <DeleteIcon sx={{ fontSize: 12 }} />
                            </IconButton>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                ))}
              </Box>
            )}

            {/* ── Completed entries table ──────────────────────────────── */}
            {finished.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" gutterBottom>Activity ที่เสร็จแล้ว</Typography>
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ width: 36 }}>#</TableCell>
                        <TableCell>Code</TableCell>
                        <TableCell>รายละเอียด</TableCell>
                        <TableCell align="center">เริ่ม</TableCell>
                        <TableCell align="center">จบ</TableCell>
                        <TableCell align="right">นาที</TableCell>
                        <TableCell align="center" sx={{ width: 56 }}>รูป</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {finished.map((log) => (
                        <React.Fragment key={log.id}>
                        <TableRow hover>
                          <TableCell sx={{ color: 'text.secondary', fontSize: '0.75rem' }}>
                            {log.sequenceNo}
                          </TableCell>
                          <TableCell>{codeChip(log)}</TableCell>
                          <TableCell>
                            <Typography variant="body2">{log.activityDescTh}</Typography>
                            {log.description && (
                              <Typography variant="caption" color="text.secondary">
                                {log.description}
                              </Typography>
                            )}
                            {log.activityCode === 'Q' && qaInspectionMap[log.id] && (
                              <Box sx={{ mt: 0.25 }}>
                                <Tooltip title={
                                  qaInspectionMap[log.id].status === 'PASS' || qaInspectionMap[log.id].status === 'FAIL'
                                    ? 'คลิกเพื่อดูรายละเอียดผล QA' : ''
                                }>
                                  <Chip
                                    size="small"
                                    label={
                                      qaInspectionMap[log.id].status === 'ACCEPTED' ? 'QA: กำลังตรวจ' :
                                      qaInspectionMap[log.id].status === 'PASS' ? 'QA: ผ่าน ✓' :
                                      qaInspectionMap[log.id].status === 'FAIL' ? 'QA: ไม่ผ่าน ✗' : 'QA: รอตรวจ'
                                    }
                                    color={
                                      qaInspectionMap[log.id].status === 'PASS' ? 'success' :
                                      qaInspectionMap[log.id].status === 'FAIL' ? 'error' :
                                      qaInspectionMap[log.id].status === 'ACCEPTED' ? 'info' : 'warning'
                                    }
                                    onClick={
                                      qaInspectionMap[log.id].status === 'PASS' || qaInspectionMap[log.id].status === 'FAIL'
                                        ? () => setExpandedQaLogId(expandedQaLogId === log.id ? null : log.id)
                                        : undefined
                                    }
                                    sx={
                                      qaInspectionMap[log.id].status === 'PASS' || qaInspectionMap[log.id].status === 'FAIL'
                                        ? { cursor: 'pointer' } : {}
                                    }
                                  />
                                </Tooltip>
                                {qaInspectionMap[log.id].status === 'FAIL' && qaInspectionMap[log.id].failReasons?.length > 0 && (
                                  <Typography variant="caption" color="error.main" display="block">
                                    NG: {qaInspectionMap[log.id].failReasons.join(', ')}
                                  </Typography>
                                )}
                              </Box>
                            )}
                          </TableCell>
                          <TableCell align="center">
                            <Typography variant="caption">{fmtTime(log.startTime)}</Typography>
                          </TableCell>
                          <TableCell align="center">
                            <Typography variant="caption">{fmtTime(log.endTime)}</Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" fontWeight={700}>
                              {log.durationMin}
                            </Typography>
                          </TableCell>
                          <TableCell align="center">
                            <Tooltip title={expandedPhotoLogId === log.id ? 'ซ่อนรูป' : 'แนบ / ดูรูป Activity'}>
                              <Badge badgeContent={photosForLog(log.id).length || null} color="primary">
                                <IconButton size="small"
                                  color={photosForLog(log.id).length > 0 ? 'primary' : 'default'}
                                  onClick={() => setExpandedPhotoLogId(
                                    expandedPhotoLogId === log.id ? null : log.id
                                  )}>
                                  <CameraAltIcon fontSize="small" />
                                </IconButton>
                              </Badge>
                            </Tooltip>
                          </TableCell>
                          <TableCell sx={{ width: 40 }}>
                            <Tooltip title={log.activityCode === 'Q' ? 'ไม่สามารถลบ Activity Q ได้' : 'ลบ'}>
                              <span>
                                <IconButton size="small" color="error"
                                  onClick={() => handleDelete(log.id)}
                                  disabled={log.activityCode === 'Q'}>
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                        {expandedPhotoLogId === log.id && (
                          <TableRow>
                            <TableCell colSpan={8} sx={{ py: 1, px: 2, bgcolor: 'action.hover' }}>
                              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
                                {photosForLog(log.id).map(p => (
                                  <Box key={p.id ?? p.filename} sx={{ position: 'relative', width: 56, height: 56 }}>
                                    <Box component="img" src={photoSrc(p)} alt="photo"
                                      sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 1,
                                        border: '1px solid', borderColor: 'primary.light' }} />
                                    <IconButton size="small" color="error"
                                      sx={{ position: 'absolute', top: -6, right: -6, bgcolor: 'background.paper', p: 0.2 }}
                                      onClick={() => removePhoto(p.id)}>
                                      <DeleteIcon sx={{ fontSize: 12 }} />
                                    </IconButton>
                                  </Box>
                                ))}
                                <Tooltip title="เพิ่มรูปใน Activity นี้">
                                  <IconButton size="small" color="primary"
                                    onClick={(e) => handleActivityCamera(log.id, e)} disabled={uploadingPhoto}>
                                    <CameraAltIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                {photosForLog(log.id).length === 0 && (
                                  <Typography variant="caption" color="text.secondary">
                                    ยังไม่มีรูป — กด 📷 เพื่อเพิ่ม
                                  </Typography>
                                )}
                              </Box>
                              <TextField
                                size="small" fullWidth sx={{ mt: 0.5 }}
                                placeholder="หมายเหตุกิจกรรมนี้…"
                                value={activityNotes[log.id] || ''}
                                onChange={(e) => setActivityNotes(prev => ({ ...prev, [log.id]: e.target.value }))}
                                onBlur={(e) => handleSaveActivityNote(log.id, e.target.value)}
                                inputProps={{ style: { fontSize: '0.78rem', padding: '4px 8px' } }}
                              />
                            </TableCell>
                          </TableRow>
                        )}
                        {expandedQaLogId === log.id && log.activityCode === 'Q' && qaInspectionMap[log.id] && (
                          <TableRow>
                            <TableCell colSpan={8} sx={{
                              py: 1.5, px: 2,
                              bgcolor: qaInspectionMap[log.id].status === 'PASS'
                                ? 'rgba(46,125,50,0.06)' : 'rgba(211,47,47,0.06)',
                              borderLeft: '3px solid',
                              borderColor: qaInspectionMap[log.id].status === 'PASS' ? 'success.main' : 'error.main',
                            }}>
                              <Typography variant="subtitle2" sx={{
                                mb: 1,
                                color: qaInspectionMap[log.id].status === 'PASS' ? 'success.main' : 'error.main',
                              }}>
                                {qaInspectionMap[log.id].status === 'PASS' ? '✅ QA ผ่าน' : '❌ QA ไม่ผ่าน'} — ผลตรวจสอบจาก QA
                              </Typography>
                              {qaInspectionMap[log.id].status === 'FAIL' && qaInspectionMap[log.id].failReasons?.length > 0 && (
                                <Box sx={{ mb: 1 }}>
                                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
                                    เหตุผลที่ไม่ผ่าน:
                                  </Typography>
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {qaInspectionMap[log.id].failReasons.map((r, i) => (
                                      <Chip key={i} size="small" label={r} color="error" variant="outlined" />
                                    ))}
                                  </Box>
                                </Box>
                              )}
                              {qaInspectionMap[log.id].notes && (
                                <Box sx={{ mb: 1 }}>
                                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.25 }}>
                                    หมายเหตุจาก QA:
                                  </Typography>
                                  <Typography variant="body2" sx={{
                                    pl: 1, borderLeft: '3px solid',
                                    borderColor: qaInspectionMap[log.id].status === 'PASS' ? 'success.light' : 'error.light',
                                  }}>
                                    {qaInspectionMap[log.id].notes}
                                  </Typography>
                                </Box>
                              )}
                              {qaPhotosForInspection(qaInspectionMap[log.id]?.id).length > 0 ? (
                                <Box>
                                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
                                    รูปที่ QA แนบมา ({qaPhotosForInspection(qaInspectionMap[log.id]?.id).length} รูป):
                                  </Typography>
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                                    {qaPhotosForInspection(qaInspectionMap[log.id]?.id).map(p => {
                                      const src = p.previewUrl && p.previewUrl.startsWith('blob:')
                                        ? p.previewUrl
                                        : getStepPhotoUrl(p.filename);
                                      return (
                                      <Box key={p.id ?? p.filename} sx={{ width: 72, height: 72 }}>
                                        <Box component="img" src={src} alt="qa photo"
                                          sx={{
                                            width: 72, height: 72, objectFit: 'cover', borderRadius: 1,
                                            border: '2px solid',
                                            borderColor: qaInspectionMap[log.id].status === 'PASS' ? 'success.light' : 'error.light',
                                            cursor: 'pointer',
                                          }}
                                          onClick={() => window.open(src, '_blank')}
                                        />
                                      </Box>
                                      );
                                    })}
                                  </Box>
                                </Box>
                              ) : (
                                <Typography variant="caption" color="text.secondary">QA ไม่ได้แนบรูป</Typography>
                              )}
                            </TableCell>
                          </TableRow>
                        )}
                        </React.Fragment>
                      ))}
                      <TableRow>
                        <TableCell colSpan={5} align="right">
                          <Typography variant="body2" fontWeight={700}>รวม</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body1" fontWeight={900} color="success.main">
                            {totalMin}
                          </Typography>
                        </TableCell>
                        <TableCell /><TableCell />
                      </TableRow>
                    </TableBody>
                  </Table>
                </Box>
              </Box>
            )}

            {/* ── Gantt chart ──────────────────────────────────────────── */}
            {timeLogs.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Divider sx={{ mb: 1 }} />
                <Typography variant="subtitle2" gutterBottom>
                  แผนภูมิเวลา (Gantt)
                </Typography>
                <GanttChart timeLogs={timeLogs} />
              </Box>
            )}

            {timeLogs.length === 0 && (
              <Alert severity="info" sx={{ mb: 1.5 }}>
                ยังไม่มี Activity — กดปุ่ม "เริ่มจับเวลา" เพื่อเพิ่ม Activity แรก
              </Alert>
            )}

            {/* ── Mold Confirmation (shows only when Activity M is finished) ── */}
            {finished.some(l => l.activityCode === 'M') && (
              <Box sx={{
                mb: 2, p: 1.5, borderRadius: 1,
                border: '1px solid', borderColor: moldCodeTo ? 'success.light' : 'error.light',
                bgcolor: moldCodeTo ? 'rgba(46,125,50,0.05)' : 'rgba(211,47,47,0.05)',
              }}>
                <Typography variant="subtitle2" gutterBottom sx={{ color: moldCodeTo ? 'success.main' : 'error.main' }}>
                  {moldCodeTo ? '✓ ยืนยัน Mold ที่เปลี่ยน' : '⚠ กรุณาระบุ Mold ที่เปลี่ยน'}
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    size="small"
                    label="Mold เดิม (From)"
                    value={moldCodeFrom || '— ไม่ทราบ (ไม่มีข้อมูลในระบบ) —'}
                    InputProps={{ readOnly: true }}
                    sx={{ flex: 1 }}
                    helperText="Mold ที่ติดตั้งอยู่ก่อนเปลี่ยน"
                  />
                  {moldCodeTo ? (
                    <TextField
                      size="small"
                      label="Mold ใหม่ที่ติดตั้ง (To)"
                      value={moldCodeTo}
                      InputProps={{ readOnly: true }}
                      sx={{ flex: 1 }}
                      helperText="เลือกไว้ก่อนเริ่ม Activity M"
                      color="success"
                      focused
                    />
                  ) : (
                    <FormControl size="small" sx={{ flex: 1 }} required>
                      <InputLabel>Mold ใหม่ (To) *</InputLabel>
                      <Select
                        value={moldCodeTo}
                        label="Mold ใหม่ (To) *"
                        onChange={(e) => setMoldCodeTo(e.target.value)}
                        error
                      >
                        {availableMolds.map((m) => (
                          <MenuItem key={m.id} value={m.moldCode}>
                            <strong>{m.moldCode}</strong>&nbsp;—&nbsp;{m.moldName}
                          </MenuItem>
                        ))}
                      </Select>
                      <Typography variant="caption" color="error.main" sx={{ mt: 0.5, ml: 1.5 }}>
                        กรุณาเลือก Mold ที่จะติดตั้ง
                      </Typography>
                    </FormControl>
                  )}
                </Stack>
              </Box>
            )}

            {/* hidden input for activity-linked photo uploads */}
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment"
              style={{ display: 'none' }} multiple onChange={handlePhotoSelected} />
            <input ref={fileInputRef} type="file" accept="image/*"
              style={{ display: 'none' }} multiple onChange={handlePhotoSelected} />
            {uploadingPhoto && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <CircularProgress size={16} />
                <Typography variant="caption" color="text.secondary">กำลังอัปโหลดรูป…</Typography>
              </Box>
            )}

            {/* ── Notes ────────────────────────────────────────────────── */}
            <Divider sx={{ mb: 1.5 }} />
            <TextField
              size="small" fullWidth multiline rows={2}
              label="หมายเหตุ Setup (รวม)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.5 }}>
        <Button onClick={onClose} disabled={completing}>ปิด</Button>
        {running.length > 0 && (
          <Button
            variant="outlined" color="warning"
            startIcon={endingAll ? <CircularProgress size={14} /> : <StopIcon />}
            onClick={handleEndAll} disabled={endingAll || completing}
          >
            จบทั้งหมด
          </Button>
        )}
        <Tooltip title={(() => {
          if (running.length > 0) return 'จบ Activity ที่กำลังทำก่อน';
          const qLogs = finished.filter(l => l.activityCode === 'Q');
          if (!qLogs.length) return 'ต้องมี Activity Q (ตรวจคุณภาพ / FPI) ก่อน';
          const lastInsp = qaInspectionMap[qLogs[qLogs.length - 1]?.id];
          if (lastInsp?.status === 'FAIL') return 'QA ล่าสุดไม่ผ่าน — ต้องทำ Activity Q ใหม่จนผ่านก่อน';
          if (lastInsp?.status === 'PENDING') return 'รอ QA ตรวจสอบ Activity Q ล่าสุดอยู่';
          return '';
        })()}>
          <span>
            <Button
              variant="contained" color="success"
              startIcon={completing
                ? <CircularProgress size={14} color="inherit" />
                : <CheckCircleOutlineIcon />}
              onClick={handleComplete}
              disabled={completing || running.length > 0}
            >
              {completing ? 'กำลังบันทึก…' : 'Setup เสร็จสิ้น'}
            </Button>
          </span>
        </Tooltip>
      </DialogActions>
    </Dialog>

    {/* ── Photo source menu ────────────────────────────────────────────────── */}
    <Menu
      anchorEl={photoMenuAnchor}
      open={Boolean(photoMenuAnchor)}
      onClose={handlePhotoMenuClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      transformOrigin={{ vertical: 'top', horizontal: 'center' }}
    >
      <MenuItem onClick={handleOpenCamera}>
        <ListItemIcon><PhotoCameraIcon fontSize="small" /></ListItemIcon>
        <ListItemText primary="ถ่ายรูปจากกล้อง" />
      </MenuItem>
      <MenuItem onClick={handleOpenGallery}>
        <ListItemIcon><CollectionsIcon fontSize="small" /></ListItemIcon>
        <ListItemText primary="เลือกจากคลังภาพ" />
      </MenuItem>
    </Menu>

    {/* ── Mold selection dialog before Activity M ───────────────────────────── */}
    <Dialog open={moldSelectForActivity} onClose={() => setMoldSelectForActivity(false)} maxWidth="sm" fullWidth>
      <DialogTitle>เลือก Mold ก่อนเริ่มเปลี่ยน</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          กรุณาเลือก Mold ที่จะนำมาติดตั้ง ก่อนเริ่มบันทึกเวลาเปลี่ยนแม่พิมพ์
        </Typography>
        {availableMolds.length === 0 ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            ไม่พบ Mold ในระบบสำหรับงานนี้ — กรุณาไปเพิ่มข้อมูล Mold ที่หน้า Admin ก่อนดำเนินการ
          </Alert>
        ) : (
          <FormControl fullWidth required>
            <InputLabel>Mold ที่จะติดตั้ง *</InputLabel>
            <Select
              value={pendingMoldCode}
              label="Mold ที่จะติดตั้ง *"
              onChange={(e) => setPendingMoldCode(e.target.value)}
            >
              {availableMolds.map((m) => (
                <MenuItem key={m.id} value={m.moldCode}>
                  <strong>{m.moldCode}</strong>&nbsp;—&nbsp;{m.moldName}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setMoldSelectForActivity(false)}>ยกเลิก</Button>
        {availableMolds.length > 0 && (
          <Button
            variant="contained"
            disabled={!pendingMoldCode || adding}
            onClick={handleConfirmMoldForActivity}
            startIcon={adding ? <CircularProgress size={14} color="inherit" /> : <PlayArrowIcon />}
          >
            ยืนยันและเริ่มจับเวลา
          </Button>
        )}
      </DialogActions>
    </Dialog>

    {/* ── QA Response Notification ─────────────────────────────────────────── */}
    <Snackbar
      open={Boolean(qaNotification)}
      autoHideDuration={8000}
      onClose={() => setQaNotification(null)}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
    >
      {qaNotification && (
        <Alert
          severity={qaNotification.severity}
          onClose={() => setQaNotification(null)}
          sx={{ width: '100%', fontWeight: 600 }}
        >
          {qaNotification.message}
        </Alert>
      )}
    </Snackbar>
    </>
  );
};

export default SetupTimeLogDialog;

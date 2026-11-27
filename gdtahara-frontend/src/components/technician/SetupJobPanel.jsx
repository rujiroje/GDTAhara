import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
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
  MenuItem,
  Select,
  Snackbar,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import BuildIcon from '@mui/icons-material/Build';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import RefreshIcon from '@mui/icons-material/Refresh';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { useAuth } from '../../App';
import { getPendingSetupJobs, getMoldsForSetup, skipSetup, startSetup, getSetupQaInspectionForJob } from '../../api/phase1Api';
import SetupTimeLogDialog from './SetupTimeLogDialog';

const STATUS_COLOR = {
  PENDING: 'warning',
  IN_PROGRESS: 'primary',
  COMPLETED: 'success',
  SKIPPED: 'default',
};

// ─────────────────────────────────────────────────────────────────────────────

const SetupJobPanel = () => {
  const { user } = useAuth();
  const _rawId = user?.userId != null ? user.userId : Number(localStorage.getItem('userId') || '0');
  const userId = _rawId > 0 ? _rawId : null;

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [qaStatusMap, setQaStatusMap] = useState({}); // jobId → { status }

  // Expand/collapse for zones
  const [showAllToday, setShowAllToday] = useState(false);
  const [showDone, setShowDone] = useState(false);

  // TimeLog dialog (replaces old checklist dialog)
  const [timeLogJob, setTimeLogJob] = useState(null);

  // Mold selection dialog (shown BEFORE starting setup)
  const [moldSelectJob, setMoldSelectJob] = useState(null);
  const [availableMoldsForStart, setAvailableMoldsForStart] = useState([]);
  const [selectedStartMold, setSelectedStartMold] = useState('');
  const [loadingMoldsForStart, setLoadingMoldsForStart] = useState(false);
  const [starting, setStarting] = useState(false);

  // Skip dialog
  const [skipJob, setSkipJob] = useState(null);
  const [skipReason, setSkipReason] = useState('');
  const [skipping, setSkipping] = useState(false);

  const [snack, setSnack] = useState({ open: false, message: '', severity: 'success', duration: 4000 });
  const showSnack = (message, severity = 'success', duration = 4000) =>
    setSnack({ open: true, message, severity, duration });

  // ── Background QA polling refs ─────────────────────────────────────────────
  const timeLogJobRef = useRef(null);        // tracks currently-open dialog job
  const prevQaStatusMapRef = useRef({});     // jobId → last-seen QA status

  const loadJobs = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setLoadError('');
    try {
      const data = await getPendingSetupJobs(userId);
      const jobList = Array.isArray(data) ? data : [];
      setJobs(jobList);
      // Initialise QA baseline for IN_PROGRESS jobs (new ones only)
      const ipJobs = jobList.filter(j => j.status === 'IN_PROGRESS');
      // Remove stale entries
      Object.keys(prevQaStatusMapRef.current).forEach(id => {
        if (!ipJobs.some(j => String(j.id) === id)) delete prevQaStatusMapRef.current[id];
      });
      // Fetch QA status for all IN_PROGRESS jobs (for card display + change detection)
      const qaResults = await Promise.allSettled(
        ipJobs.map(job => getSetupQaInspectionForJob(job.id).then(r => [job.id, r]))
      );
      const newQaMap = {};
      qaResults.forEach(r => {
        if (r.status === 'fulfilled' && r.value?.[1]) {
          const [jobId, insp] = r.value;
          newQaMap[jobId] = { status: insp.status };
          if (prevQaStatusMapRef.current[jobId] === undefined) {
            prevQaStatusMapRef.current[jobId] = insp.status;
          }
        }
      });
      setQaStatusMap(newQaMap);
    } catch (err) {
      setLoadError(`โหลดงาน Setup ไม่สำเร็จ: ${err?.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  // Keep ref in sync so the polling closure always sees the current dialog job
  useEffect(() => { timeLogJobRef.current = timeLogJob; }, [timeLogJob]);

  // Re-initialise QA baseline when dialog closes (TC may have requested QA inside)
  const reinitQaBaselineForJob = useCallback((jobId) => {
    if (!jobId) return;
    getSetupQaInspectionForJob(jobId).then(insp => {
      if (insp?.status) prevQaStatusMapRef.current[jobId] = insp.status;
    }).catch(() => {});
  }, []);

  // Background QA polling — fires every 15s while there are PENDING inspections
  useEffect(() => {
    const inProgressJobs = jobs.filter(j => j.status === 'IN_PROGRESS');
    if (!inProgressJobs.length) return;
    const interval = setInterval(async () => {
      for (const job of inProgressJobs) {
        if (timeLogJobRef.current?.id === job.id) continue; // dialog handles this job
        // Only poll while inspection might still change
        const cur = prevQaStatusMapRef.current[job.id];
        if (cur === 'PASS' || cur === 'FAIL') continue;
        try {
          const insp = await getSetupQaInspectionForJob(job.id);
          if (!insp) continue;
          const prevStatus = prevQaStatusMapRef.current[job.id];
          const newStatus = insp.status;
          // Update card display whenever status changes
          if (prevStatus !== newStatus) {
            prevQaStatusMapRef.current[job.id] = newStatus;
            setQaStatusMap(prev => ({ ...prev, [job.id]: { status: newStatus } }));
          }
          if (prevStatus === 'PENDING' && (newStatus === 'PASS' || newStatus === 'FAIL')) {
            const machineName = job.machineName || `Machine ${job.machineId}`;
            if (newStatus === 'PASS') {
              showSnack(`✅ QA ผ่านแล้ว — ${machineName}`, 'success', 8000);
            } else {
              const reasons = Array.isArray(insp.failReasons) ? insp.failReasons.join(', ') : '';
              showSnack(`❌ QA ไม่ผ่าน — ${machineName}${reasons ? ': ' + reasons : ''}`, 'error', 8000);
            }
          }
        } catch { /* ignore */ }
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [jobs]);

  const openTimeLog = useCallback((job) => setTimeLogJob(job), []);

  const openMoldSelect = async (job) => {
    setMoldSelectJob(job);
    setSelectedStartMold('');
    setLoadingMoldsForStart(true);
    try {
      let molds = await getMoldsForSetup(job.machineType, job.toProductId);
      if (!Array.isArray(molds) || molds.length === 0) {
        molds = await getMoldsForSetup(job.machineType, null);
      }
      if (!Array.isArray(molds) || molds.length === 0) {
        molds = await getMoldsForSetup(null, null);
      }
      setAvailableMoldsForStart(Array.isArray(molds) ? molds : []);
    } catch {
      setAvailableMoldsForStart([]);
    } finally {
      setLoadingMoldsForStart(false);
    }
  };

  const handleConfirmStart = async () => {
    if (!selectedStartMold) return;
    setStarting(true);
    try {
      const updatedJob = await startSetup(moldSelectJob.id, selectedStartMold);
      const jobForTimelog = { ...moldSelectJob, status: 'IN_PROGRESS', plannedMoldCode: selectedStartMold, ...updatedJob };
      setMoldSelectJob(null);
      loadJobs();
      openTimeLog(jobForTimelog);
    } catch (err) {
      showSnack(`เริ่ม Setup ไม่สำเร็จ: ${err?.response?.data?.message || err.message}`, 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleSkip = async () => {
    if (!skipJob) return;
    if (!skipReason.trim()) { showSnack('กรุณาระบุเหตุผลที่ข้าม', 'warning'); return; }
    setSkipping(true);
    try {
      await skipSetup(skipJob.id, skipReason.trim());
      showSnack('ข้าม Setup แล้ว');
      setSkipJob(null);
      setSkipReason('');
      loadJobs();
    } catch (err) {
      showSnack(`ข้ามไม่สำเร็จ: ${err?.response?.data?.message || err.message}`, 'error');
    } finally {
      setSkipping(false);
    }
  };

  // ── Partition jobs into priority zones ────────────────────────────────────
  const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local tz

  const byRequiredBefore = (a, b) =>
    (a.requiredBefore || '99:99').localeCompare(b.requiredBefore || '99:99');

  const inProgress  = jobs.filter(j => j.status === 'IN_PROGRESS');
  const overdue     = jobs.filter(j => j.status === 'PENDING' && j.planDate < todayStr).sort(byRequiredBefore);
  const todayJobs   = jobs.filter(j => j.status === 'PENDING' && j.planDate >= todayStr).sort(byRequiredBefore);
  const done        = jobs.filter(j => j.status === 'COMPLETED' || j.status === 'SKIPPED');

  const TODAY_LIMIT   = 5;
  const visibleToday  = showAllToday ? todayJobs : todayJobs.slice(0, TODAY_LIMIT);
  const activeCount   = inProgress.length + overdue.length + todayJobs.length;

  // ── Job card renderer ─────────────────────────────────────────────────────
  const renderJobCard = (job, borderColor, isOverdue = false) => (
    <Card
      key={job.id}
      variant="outlined"
      sx={{ mb: 1.5, borderLeft: '4px solid', borderColor }}
    >
      <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
          <Box>
            <Typography variant="subtitle1" fontWeight={700}>
              {job.machineName || job.machineCode || `Machine ${job.machineId}`}
              {job.machineType && (
                <Chip label={job.machineType} size="small" sx={{ ml: 1, fontSize: '0.7rem' }} />
              )}
              {isOverdue && (
                <Chip label="เลยกำหนด" color="error" size="small" sx={{ ml: 1, fontSize: '0.7rem' }} />
              )}
            </Typography>
            {/* QA inspection status badge (IN_PROGRESS jobs only) */}
            {job.status === 'IN_PROGRESS' && qaStatusMap[job.id] && (() => {
              const qs = qaStatusMap[job.id].status;
              if (qs === 'PENDING')  return <Chip label="⏳ รอ QA" color="warning" size="small" sx={{ mt: 0.5 }} />;
              if (qs === 'ACCEPTED') return <Chip label="🔍 QA กำลังตรวจ" color="info" size="small" sx={{ mt: 0.5 }} />;
              if (qs === 'PASS')     return <Chip label="✅ QA ผ่าน" color="success" size="small" sx={{ mt: 0.5 }} />;
              if (qs === 'FAIL')     return <Chip label="❌ QA ไม่ผ่าน" color="error" size="small" sx={{ mt: 0.5 }} />;
              return null;
            })()}
            <Typography variant="body2" color="text.secondary">
              วันที่: {job.planDate}
              &nbsp;&nbsp;|&nbsp;&nbsp;
              <strong>{job.fromProductCode || '—'}</strong>
              {' → '}
              <strong>{job.toProductCode || '—'}</strong>
            </Typography>
            {job.requiredBefore && (
              <Typography variant="caption" color={isOverdue ? 'error.main' : 'text.secondary'}>
                ต้องเสร็จก่อน {job.requiredBefore}
              </Typography>
            )}
          </Box>
          <Chip
            label={job.status}
            color={STATUS_COLOR[job.status] || 'default'}
            size="small"
          />
        </Box>

        <Divider sx={{ mb: 1 }} />

        <Stack direction="row" spacing={1}>
          {job.status === 'PENDING' && (
            <Button
              variant="contained"
              size="small"
              startIcon={<BuildIcon />}
              onClick={() => openMoldSelect(job)}
            >
              เริ่ม Setup
            </Button>
          )}
          {job.status === 'IN_PROGRESS' && (
            <Button
              variant="contained"
              color="success"
              size="small"
              startIcon={<CheckCircleOutlineIcon />}
              onClick={() => openTimeLog(job)}
            >
              บันทึก TimeLog
            </Button>
          )}
          {(job.status === 'PENDING' || job.status === 'IN_PROGRESS') && (
            <Button
              variant="outlined"
              size="small"
              color="inherit"
              startIcon={<SkipNextIcon />}
              onClick={() => { setSkipJob(job); setSkipReason(''); }}
            >
              ข้าม
            </Button>
          )}
        </Stack>
      </CardContent>
    </Card>
  );

  const ZoneHeader = ({ label, count, color, sx }) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, ...sx }}>
      <Chip label={label} color={color} size="small" />
      <Typography variant="caption" color="text.secondary">{count} งาน</Typography>
    </Box>
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Box sx={{ mb: 3 }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <BuildIcon color="warning" />
        <Typography variant="h6" fontWeight={700}>งาน Setup เครื่องจักร</Typography>
        <Tooltip title="รีเฟรช">
          <span>
            <IconButton size="small" onClick={loadJobs} disabled={loading}>
              {loading ? <CircularProgress size={16} /> : <RefreshIcon />}
            </IconButton>
          </span>
        </Tooltip>
        {activeCount > 0 && (
          <Chip label={`${activeCount} งานที่รอ`} color="warning" size="small" />
        )}
      </Box>

      {loadError && <Alert severity="error" sx={{ mb: 1.5 }}>{loadError}</Alert>}

      {!loading && jobs.length === 0 && !loadError && (
        <Alert severity="info" sx={{ mb: 1 }}>ไม่มีงาน Setup ที่รอดำเนินการ</Alert>
      )}

      {/* ── Zone 1: IN_PROGRESS ────────────────────────────────────────────── */}
      {inProgress.length > 0 && (
        <>
          <ZoneHeader label="ทำอยู่" count={inProgress.length} color="primary" />
          {inProgress.map(job => renderJobCard(job, 'primary.main'))}
        </>
      )}

      {/* ── Zone 2: Overdue (เลยกำหนด) ─────────────────────────────────────── */}
      {overdue.length > 0 && (
        <>
          <ZoneHeader
            label="⚠️ เลยกำหนด"
            count={overdue.length}
            color="error"
            sx={{ mt: inProgress.length > 0 ? 2 : 0 }}
          />
          {overdue.map(job => renderJobCard(job, 'error.main', true))}
        </>
      )}

      {/* ── Zone 3: Due Today (วันนี้) ──────────────────────────────────────── */}
      {todayJobs.length > 0 && (
        <>
          <ZoneHeader
            label="วันนี้"
            count={todayJobs.length}
            color="warning"
            sx={{ mt: (inProgress.length + overdue.length) > 0 ? 2 : 0 }}
          />
          {visibleToday.map(job => renderJobCard(job, 'warning.main'))}
          {todayJobs.length > TODAY_LIMIT && (
            <Button
              size="small"
              variant="text"
              endIcon={showAllToday ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              onClick={() => setShowAllToday(p => !p)}
              sx={{ mt: 0.5, mb: 0.5 }}
            >
              {showAllToday
                ? 'แสดงน้อยลง'
                : `แสดงเพิ่มอีก ${todayJobs.length - TODAY_LIMIT} รายการ`}
            </Button>
          )}
        </>
      )}

      {/* ── Zone 4: Done / Skipped ──────────────────────────────────────────── */}
      {done.length > 0 && (
        <>
          <Box
            sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2, mb: 1, cursor: 'pointer' }}
            onClick={() => setShowDone(p => !p)}
          >
            <Chip
              label={showDone ? '▲ เสร็จ/ข้าม' : '▼ เสร็จ/ข้าม'}
              color="default"
              size="small"
              clickable
            />
            <Typography variant="caption" color="text.secondary">{done.length} งาน</Typography>
          </Box>
          {showDone && done.map(job => renderJobCard(job, 'grey.400'))}
        </>
      )}

      {/* ── Setup TimeLog Dialog (W19a) ─────────────────────────────────────── */}
      <SetupTimeLogDialog
        job={timeLogJob}
        open={Boolean(timeLogJob)}
        onClose={() => {
          reinitQaBaselineForJob(timeLogJob?.id);
          setTimeLogJob(null);
        }}
        onCompleted={() => {
          showSnack('Setup เสร็จสิ้น — ระบบบันทึก Downtime Event เพื่อคำนวณ OEE แล้ว');
          setTimeLogJob(null);
          loadJobs();
        }}
      />

      {/* ── Mold Selection Dialog (before starting setup) ───────────────────── */}
      <Dialog
        open={Boolean(moldSelectJob)}
        onClose={() => !starting && setMoldSelectJob(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>เลือก Mold สำหรับ Setup</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            {moldSelectJob && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                เครื่อง: <strong>{moldSelectJob.machineCode}</strong>
                {' · '}เปลี่ยนเป็น: <strong>{moldSelectJob.toProductCode}</strong>
              </Typography>
            )}
            {loadingMoldsForStart ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <CircularProgress size={24} />
              </Box>
            ) : availableMoldsForStart.length === 0 ? (
              <Alert severity="warning">
                ไม่พบ Mold ที่ใช้ได้สำหรับสินค้านี้ — กรุณาเพิ่ม Mold ในหน้า Admin ก่อน
              </Alert>
            ) : (
              <FormControl fullWidth required>
                <InputLabel>เลือก Mold *</InputLabel>
                <Select
                  value={selectedStartMold}
                  label="เลือก Mold *"
                  onChange={e => setSelectedStartMold(e.target.value)}
                >
                  {availableMoldsForStart.map(m => (
                    <MenuItem key={m.moldCode} value={m.moldCode}>
                      <Box>
                        <Typography variant="body2" fontWeight={600}>{m.moldCode}</Typography>
                        {m.moldName && m.moldName !== m.moldCode && (
                          <Typography variant="caption" color="text.secondary">{m.moldName}</Typography>
                        )}
                        {m.workCavityNo && (
                          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                            · Cavity: {m.workCavityNo}
                          </Typography>
                        )}
                      </Box>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMoldSelectJob(null)} disabled={starting}>ยกเลิก</Button>
          <Button
            variant="contained"
            onClick={handleConfirmStart}
            disabled={!selectedStartMold || starting || availableMoldsForStart.length === 0}
            startIcon={starting ? <CircularProgress size={16} color="inherit" /> : <BuildIcon />}
          >
            {starting ? 'กำลังเริ่ม...' : 'ยืนยันและเริ่ม Setup'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Skip Dialog ─────────────────────────────────────────────────────── */}
      <Dialog
        open={Boolean(skipJob)}
        onClose={() => !skipping && setSkipJob(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>
          ข้ามงาน Setup
          <Typography variant="body2" color="text.secondary">{skipJob?.machineName}</Typography>
        </DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            multiline
            rows={3}
            label="เหตุผลที่ข้าม *"
            sx={{ mt: 1 }}
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSkipJob(null)} disabled={skipping}>ยกเลิก</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={handleSkip}
            disabled={skipping}
            startIcon={skipping ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {skipping ? 'กำลังบันทึก…' : 'ยืนยันข้าม'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Snackbar ────────────────────────────────────────────────────────── */}
      <Snackbar
        open={snack.open}
        autoHideDuration={snack.duration}
        onClose={() => setSnack((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity={snack.severity}
          onClose={() => setSnack((s) => ({ ...s, open: false }))}
          sx={{ width: '100%' }}
        >
          {snack.message}
        </Alert>
      </Snackbar>

    </Box>
  );
};

export default SetupJobPanel;

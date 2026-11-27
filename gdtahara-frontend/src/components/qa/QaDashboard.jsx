import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Snackbar,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import {
  getSetupQaInspections,
  acceptSetupQaInspection,
  respondSetupQaInspection,
  uploadSetupJobPhoto,
} from '../../api/phase1Api';
import MachineSelectGrid from '../common/MachineSelectGrid';

// Live elapsed timer component (shows HH:MM:SS from a given ISO timestamp)
const ElapsedTimer = ({ fromIso }) => {
  const [elapsed, setElapsed] = React.useState('');
  React.useEffect(() => {
    if (!fromIso) return;
    const start = new Date(fromIso).getTime();
    const tick = () => {
      const diff = Math.max(0, Math.floor((Date.now() - start) / 1000));
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setElapsed(
        (h > 0 ? String(h).padStart(2, '0') + ':' : '') +
        String(m).padStart(2, '0') + ':' +
        String(s).padStart(2, '0')
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [fromIso]);
  return <>{elapsed}</>;
};

// --- Fail reasons for setup QA ---
const SETUP_FAIL_REASONS = [
  'Appearance',
  'Thickness ตก spec',
  'ความหนาผนังที่บางที่สุด ตก spec',
  'Dimension',
  'น้ำหนัก > spec',
  'น้ำหนัก < spec',
  'Over flow > spec',
  'Over flow < spec',
  'EVOH จุดบาง < spec',
  'EVOH รอบตัว < spec',
  'Compression < spec',
  'Deramin',
  'Drop Test',
  'Leak Test',
  'Seal ปากขวด NG',
  'ค่าแรงกดปิด-เปิดฝา ตก Spec',
  'อื่นๆ',
];

// --- Legacy API (existing NG log feature) ---
const API_URL = `${import.meta.env.BASE_URL}api`;
const api = axios.create({ baseURL: API_URL });
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
}, error => Promise.reject(error));

// --- Shared Components ---
const Modal = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div className="modal-header">
          <h3>{title}</h3>
          <button onClick={onClose} className="modal-close-button">&times;</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
};

// ── Setup Inspection Tab ──────────────────────────────────────────────────────

const SetupInspectionTab = () => {
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [successAlert, setSuccessAlert] = useState('');
  const [errorAlert, setErrorAlert] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [newSnack, setNewSnack] = useState('');
  const [newlyArrivedIds, setNewlyArrivedIds] = useState(new Set());
  const knownIdsRef = useRef(null); // null = not yet initialized

  // Accept state
  const [accepting, setAccepting] = useState(null); // inspId being accepted

  // Pass dialog state
  const [passTarget, setPassTarget] = useState(null);
  const [passNotes, setPassNotes] = useState('');
  const [passPhotos, setPassPhotos] = useState([]);
  const [passSubmitting, setPassSubmitting] = useState(false);

  // Fail dialog state
  const [failTarget, setFailTarget] = useState(null);
  const [selectedReasons, setSelectedReasons] = useState([]);
  const [failNotes, setFailNotes] = useState('');
  const [failPhotos, setFailPhotos] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadInspections = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await getSetupQaInspections('ACTIVE');
      setInspections(data);
      setLastRefreshed(new Date());
      // Detect newly arrived inspections (skip on first load)
      if (knownIdsRef.current !== null) {
        const arrived = data.filter(i => !knownIdsRef.current.has(i.id));
        if (arrived.length > 0) {
          const arrivedIds = new Set(arrived.map(i => i.id));
          setNewlyArrivedIds(arrivedIds);
          setNewSnack(`🔔 มีรายการตรวจสอบ Setup ใหม่ ${arrived.length} รายการ`);
          setTimeout(() => setNewlyArrivedIds(new Set()), 6000);
        }
      }
      knownIdsRef.current = new Set(data.map(i => i.id));
    } catch {
      if (!silent) setErrorAlert('โหลดรายการตรวจสอบ Setup ไม่สำเร็จ');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInspections(false);
    const timer = setInterval(() => loadInspections(true), 30000);
    return () => clearInterval(timer);
  }, [loadInspections]);

  const handleAccept = async (insp) => {
    setAccepting(insp.id);
    try {
      const updated = await acceptSetupQaInspection(insp.id);
      setInspections(prev => prev.map(i => i.id === updated.id ? updated : i));
      setSuccessAlert(`✓ รับเรื่องแล้ว — ${insp.machineName || `Job #${insp.jobId}`} (เริ่มจับเวลา)`);
    } catch (e) {
      setErrorAlert(e?.response?.data || 'รับเรื่องไม่สำเร็จ');
    } finally {
      setAccepting(null);
    }
  };

  const openPassDialog = (insp) => {
    setPassTarget(insp);
    setPassNotes('');
    setPassPhotos([]);
  };

  const handlePassPhotoAdd = (e) => {
    const files = Array.from(e.target.files || []);
    setPassPhotos(prev => [
      ...prev,
      ...files.map(f => ({ file: f, previewUrl: URL.createObjectURL(f) })),
    ]);
    e.target.value = '';
  };

  const handlePassSubmit = async () => {
    setPassSubmitting(true);
    try {
      await respondSetupQaInspection(passTarget.id, true, [], passNotes);
      for (const p of passPhotos) {
        await uploadSetupJobPhoto(passTarget.jobId, p.file, null, passTarget.id);
      }
      setSuccessAlert(`✓ ผ่าน — ${passTarget.machineName || `Job #${passTarget.jobId}`}`);
      setInspections(prev => prev.filter(i => i.id !== passTarget.id));
      setPassTarget(null);
    } catch {
      setErrorAlert('บันทึกผลไม่สำเร็จ');
    } finally {
      setPassSubmitting(false);
    }
  };

  const openFailDialog = (insp) => {
    setFailTarget(insp);
    setSelectedReasons([]);
    setFailNotes('');
    setFailPhotos([]);
  };

  const handleFailPhotoAdd = (e) => {
    const files = Array.from(e.target.files || []);
    setFailPhotos(prev => [
      ...prev,
      ...files.map(f => ({ file: f, previewUrl: URL.createObjectURL(f) })),
    ]);
    e.target.value = '';
  };

  const toggleReason = (reason) => {
    setSelectedReasons(prev =>
      prev.includes(reason) ? prev.filter(r => r !== reason) : [...prev, reason]
    );
  };

  const handleFailSubmit = async () => {
    if (selectedReasons.length === 0) {
      setErrorAlert('กรุณาเลือกเหตุผลอย่างน้อย 1 ข้อ');
      return;
    }
    setSubmitting(true);
    try {
      await respondSetupQaInspection(failTarget.id, false, selectedReasons, failNotes, null);
      for (const p of failPhotos) {
        await uploadSetupJobPhoto(failTarget.jobId, p.file, null, failTarget.id);
      }
      setSuccessAlert(`✗ ไม่ผ่าน — ${failTarget.machineName || `Job #${failTarget.jobId}`}: ${selectedReasons.join(', ')}`);
      setInspections(prev => prev.filter(i => i.id !== failTarget.id));
      setFailTarget(null);
    } catch {
      setErrorAlert('บันทึกผลไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  const fmtTime = (iso) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('th-TH', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    } catch { return iso; }
  };

  return (
    <Box sx={{ p: 1 }}>
      {successAlert && (
        <Alert severity="success" onClose={() => setSuccessAlert('')} sx={{ mb: 2 }}>
          {successAlert}
        </Alert>
      )}
      {errorAlert && (
        <Alert severity="error" onClose={() => setErrorAlert('')} sx={{ mb: 2 }}>
          {errorAlert}
        </Alert>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Typography variant="h6">รายการรอตรวจสอบ Setup</Typography>
        <Chip label={inspections.length} color="warning" size="small" />
        <Button size="small" onClick={() => loadInspections(false)} disabled={loading}>
          {loading ? <CircularProgress size={14} /> : 'รีเฟรช'}
        </Button>
        {lastRefreshed && (
          <Typography variant="caption" color="text.disabled" sx={{ ml: 'auto' }}>
            รีเฟรชล่าสุด {lastRefreshed.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            {' '}(อัตโนมัติทุก 30 วิ)
          </Typography>
        )}
      </Box>

      {!loading && inspections.length === 0 && (
        <Alert severity="info">ไม่มีรายการรอตรวจสอบ Setup</Alert>
      )}

      {inspections.map(insp => {
        const isAccepted = insp.status === 'ACCEPTED';
        const borderColor = isAccepted ? 'primary.main'
          : newlyArrivedIds.has(insp.id) ? 'info.main' : 'warning.main';
        return (
          <Card key={insp.id} variant="outlined" sx={{
            mb: 1.5,
            borderColor,
            borderWidth: isAccepted || newlyArrivedIds.has(insp.id) ? 2 : 1,
            boxShadow: isAccepted ? '0 0 0 3px rgba(25,118,210,0.15)'
              : newlyArrivedIds.has(insp.id) ? '0 0 0 3px rgba(2,136,209,0.2)' : 'none',
            transition: 'all 0.4s ease',
          }}>
            <CardContent sx={{ pb: 0.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle1" fontWeight={700}>
                  {insp.machineName || `Job #${insp.jobId}`}
                </Typography>
                {insp.machineType && (
                  <Chip label={insp.machineType} size="small" sx={{ fontSize: '0.7rem' }} />
                )}
                {isAccepted ? (
                  <Chip
                    label={<>⏱ <ElapsedTimer fromIso={insp.acceptedAt} /></>}
                    color="primary" size="small"
                    sx={{ fontFamily: 'monospace', fontWeight: 700 }}
                  />
                ) : (
                  <Chip label="รอตรวจสอบ" color="warning" size="small" />
                )}
              </Box>
              <Typography variant="body2" color="text.secondary">
                {insp.fromProduct || '—'} → {insp.toProduct || '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                ร้องขอ: {fmtTime(insp.requestedAt)}
                {isAccepted && insp.acceptedByUsername && (
                  <> · รับเรื่องโดย <strong>{insp.acceptedByUsername}</strong></>
                )}
              </Typography>
            </CardContent>
            <CardActions sx={{ pt: 0 }}>
              {!isAccepted && (
                <Tooltip title="รับเรื่องเพื่อเริ่มจับเวลา">
                  <Button
                    size="small"
                    variant="outlined"
                    color="primary"
                    startIcon={accepting === insp.id ? <CircularProgress size={14} color="inherit" /> : null}
                    onClick={() => handleAccept(insp)}
                    disabled={accepting === insp.id}
                  >
                    รับเรื่อง
                  </Button>
                </Tooltip>
              )}
              <Button
                size="small"
                variant="contained"
                color="success"
                startIcon={<CheckCircleIcon />}
                onClick={() => openPassDialog(insp)}
              >
                ผ่าน
              </Button>
              <Button
                size="small"
                variant="contained"
                color="error"
                startIcon={<CancelIcon />}
                onClick={() => openFailDialog(insp)}
              >
                ไม่ผ่าน
              </Button>
            </CardActions>
          </Card>
        );
      })}

      {/* Pass dialog */}
      <Dialog open={Boolean(passTarget)} onClose={() => setPassTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>ผลการตรวจสอบ: ผ่าน — {passTarget?.machineName || ''}</DialogTitle>
        <DialogContent>
          <TextField
            size="small" fullWidth multiline rows={2}
            label="หมายเหตุ (ถ้ามี)"
            value={passNotes}
            onChange={(e) => setPassNotes(e.target.value)}
            sx={{ mt: 1 }}
          />
          <Box sx={{ mt: 1.5 }}>
            <Button size="small" variant="outlined" component="label" startIcon={<CheckCircleIcon />}>
              แนบรูปภาพ
              <input type="file" accept="image/*" multiple hidden onChange={handlePassPhotoAdd} />
            </Button>
            {passPhotos.length > 0 && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                {passPhotos.map((p, i) => (
                  <Box key={i} sx={{ position: 'relative' }}>
                    <img src={p.previewUrl} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 4 }} />
                    <IconButton
                      size="small"
                      sx={{ position: 'absolute', top: -6, right: -6, bgcolor: 'background.paper', p: '2px' }}
                      onClick={() => setPassPhotos(prev => prev.filter((_, j) => j !== i))}
                    >×</IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPassTarget(null)} disabled={passSubmitting}>ยกเลิก</Button>
          <Button
            variant="contained" color="success"
            onClick={handlePassSubmit}
            disabled={passSubmitting}
            startIcon={passSubmitting ? <CircularProgress size={14} color="inherit" /> : <CheckCircleIcon />}
          >
            ยืนยัน ผ่าน
          </Button>
        </DialogActions>
      </Dialog>

      {/* Fail reasons dialog */}
      <Dialog open={Boolean(failTarget)} onClose={() => setFailTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>เหตุผลที่ไม่ผ่าน — {failTarget?.machineName || ''}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            เลือกเหตุผลที่พบ (เลือกได้หลายข้อ):
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 0 }}>
            {SETUP_FAIL_REASONS.map(reason => (
              <FormControlLabel
                key={reason}
                control={
                  <Checkbox
                    size="small"
                    checked={selectedReasons.includes(reason)}
                    onChange={() => toggleReason(reason)}
                  />
                }
                label={<Typography variant="body2">{reason}</Typography>}
              />
            ))}
          </Box>
          <TextField
            size="small"
            fullWidth
            multiline
            rows={2}
            label="หมายเหตุเพิ่มเติม (ถ้ามี)"
            value={failNotes}
            onChange={(e) => setFailNotes(e.target.value)}
            sx={{ mt: 1.5 }}
          />
          <Box sx={{ mt: 1.5 }}>
            <Button size="small" variant="outlined" component="label" startIcon={<CancelIcon />}>
              แนบรูปภาพ
              <input type="file" accept="image/*" multiple hidden onChange={handleFailPhotoAdd} />
            </Button>
            {failPhotos.length > 0 && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                {failPhotos.map((p, i) => (
                  <Box key={i} sx={{ position: 'relative' }}>
                    <img src={p.previewUrl} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 4 }} />
                    <IconButton
                      size="small"
                      sx={{ position: 'absolute', top: -6, right: -6, bgcolor: 'background.paper', p: '2px' }}
                      onClick={() => setFailPhotos(prev => prev.filter((_, j) => j !== i))}
                    >×</IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFailTarget(null)} disabled={submitting}>ยกเลิก</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleFailSubmit}
            disabled={submitting || selectedReasons.length === 0}
            startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <CancelIcon />}
          >
            บันทึกผล NG
          </Button>
        </DialogActions>
      </Dialog>

      {/* New inspection notification */}
      <Snackbar
        open={Boolean(newSnack)}
        autoHideDuration={8000}
        onClose={() => setNewSnack('')}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert severity="info" onClose={() => setNewSnack('')} sx={{ width: '100%', fontWeight: 600 }}>
          {newSnack}
        </Alert>
      </Snackbar>
    </Box>
  );
};

// ── Main QA Dashboard ─────────────────────────────────────────────────────────

const QaDashboard = () => {
  const [activeTab, setActiveTab] = useState(0);

  // ── Global pending count (shows badge + banner regardless of active tab) ──
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const data = await getSetupQaInspections('ACTIVE');
        setPendingCount(Array.isArray(data) ? data.filter(i => i.status === 'PENDING').length : 0);
      } catch {}
    };
    fetchCount();
    const timer = setInterval(fetchCount, 30000);
    return () => clearInterval(timer);
  }, []);

  // ── Tab 0 state (existing NG log feature) ─────────────────────────────────
  const [activeReports, setActiveReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [error, setError] = useState('');
  const [ngTypes, setNgTypes] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedNg, setSelectedNg] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [qaHistory, setQaHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [editingLog, setEditingLog] = useState(null);
  const [editQuantity, setEditQuantity] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState('');

  useEffect(() => {
    const fetchActiveReports = async () => {
      try {
        const response = await api.get('/qa/reports/active');
        setActiveReports(response.data);
      } catch (err) {
        console.error('Error fetching QA reports:', err);
        setError('ไม่สามารถดึงรายการใบสั่งผลิตได้');
      }
    };
    fetchActiveReports();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setCurrentUser(payload.sub || '');
      } catch (e) {
        console.error('Error parsing token:', e);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedReport) {
      const fetchNgTypes = async () => {
        try {
          const response = await api.get('/qa/ng-types');
          setNgTypes(response.data);
        } catch (err) {
          console.error('Could not fetch QA NG types', err);
          setError('ไม่สามารถดึงรายการ NG Types ได้');
        }
      };
      const fetchQaHistory = async () => {
        try {
          const response = await api.get(`/qa/reports/${selectedReport.id}/qa-history`);
          setQaHistory(response.data);
        } catch (err) {
          console.error('Could not fetch QA history', err);
        }
      };
      fetchNgTypes();
      fetchQaHistory();
    }
  }, [selectedReport]);

  const handleOpenModal = (ng) => { setSelectedNg(ng); setQuantity(1); setIsModalOpen(true); };
  const handleCloseModal = () => { setIsModalOpen(false); setSelectedNg(null); };

  const handleRecordQaNg = async (e) => {
    e.preventDefault();
    if (!quantity || parseInt(quantity, 10) <= 0) { alert('กรุณากรอกจำนวนที่ถูกต้อง'); return; }
    try {
      await api.post(`/qa/reports/${selectedReport.id}/ng-logs`, {
        ngTypeId: selectedNg.id,
        quantity: parseInt(quantity, 10),
      });
      alert('บันทึกของเสียสำเร็จ');
      handleCloseModal();
      const historyResponse = await api.get(`/qa/reports/${selectedReport.id}/qa-history`);
      setQaHistory(historyResponse.data);
    } catch (err) {
      alert(err.response?.data || 'เกิดข้อผิดพลาดในการบันทึก');
    }
  };

  const handleEditLog = (logItem) => { setEditingLog(logItem); setEditQuantity(logItem.quantity); setIsEditModalOpen(true); };
  const handleCloseEditModal = () => { setIsEditModalOpen(false); setEditingLog(null); setEditQuantity(0); };

  const handleUpdateLog = async (e) => {
    e.preventDefault();
    if (editQuantity < 0) { alert('จำนวนต้องไม่ติดลบ (ใส่ 0 หากต้องการลบ)'); return; }
    try {
      await api.put(`/qa/ng-logs/${editingLog.id}`, { quantity: parseInt(editQuantity, 10) });
      alert(editQuantity === 0 ? 'ลบรายการสำเร็จ' : 'แก้ไขจำนวนสำเร็จ');
      handleCloseEditModal();
      const historyResponse = await api.get(`/qa/reports/${selectedReport.id}/qa-history`);
      setQaHistory(historyResponse.data);
    } catch (err) {
      alert(err.response?.data || 'เกิดข้อผิดพลาดในการแก้ไข');
    }
  };

  const ngLogContent = selectedReport ? (
    <div className="dashboard-card">
      <button onClick={() => setSelectedReport(null)} className="back-button">&larr; กลับไปหน้ารายการ</button>
      <h2 className="dashboard-title">บันทึกผลการตรวจสอบคุณภาพ</h2>
      <div className="selected-report-info">
        <span><strong>เครื่องจักร:</strong> {selectedReport.machineName}</span>
        <span><strong>ผลิตภัณฑ์:</strong> {selectedReport.productName}</span>
      </div>
      <h3 className="dashboard-subtitle">บันทึกของเสีย (NG) จากการสุ่มตรวจ</h3>
      <div className="ng-buttons-container">
        {ngTypes.map((ng, index) => (
          <button key={ng.id} className={`ng-button ng-color-${index % 10}`} onClick={() => handleOpenModal(ng)}>
            {ng.ngDescriptionTh}
          </button>
        ))}
      </div>
      <div className="qa-history-section">
        <div className="history-header">
          <h3 className="dashboard-subtitle">ประวัติการตรวจสอบคุณภาพ</h3>
          <button className="toggle-history-button" onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? 'ซ่อนประวัติ' : `แสดงประวัติ (${qaHistory.length} รายการ)`}
          </button>
        </div>
        {showHistory && (
          <div className="history-content">
            {qaHistory.length === 0 ? (
              <p className="no-history">ยังไม่มีประวัติการตรวจสอบคุณภาพในใบสั่งผลิตนี้</p>
            ) : (
              <div className="history-table">
                <table>
                  <thead>
                    <tr><th>วันที่/เวลา</th><th>ผู้ตรวจ</th><th>ประเภทของเสีย</th><th>จำนวน</th><th>จัดการ</th></tr>
                  </thead>
                  <tbody>
                    {qaHistory.map((item, index) => (
                      <tr key={item.id || index}>
                        <td>{item.timestamp}</td>
                        <td>{item.qaUser}</td>
                        <td>{item.ngType}</td>
                        <td>{item.quantity} ชิ้น</td>
                        <td>
                          {item.qaUser === currentUser ? (
                            <button className="edit-log-button" onClick={() => handleEditLog(item)} title="แก้ไขจำนวน">✏️ แก้ไข</button>
                          ) : <span className="no-edit">-</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
      <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={`บันทึก: ${selectedNg?.ngDescriptionTh}`}>
        <form onSubmit={handleRecordQaNg}>
          <div className="form-group">
            <label className="form-label">จำนวนที่พบ</label>
            <input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="form-input" required min="1" />
          </div>
          <div className="form-actions">
            <button type="button" onClick={handleCloseModal} className="cancel-button">ยกเลิก</button>
            <button type="submit" className="save-button">บันทึก</button>
          </div>
        </form>
      </Modal>
      <Modal isOpen={isEditModalOpen} onClose={handleCloseEditModal} title={`แก้ไข: ${editingLog?.ngType}`}>
        <form onSubmit={handleUpdateLog}>
          <div className="form-group">
            <label className="form-label">จำนวนใหม่ (ใส่ 0 เพื่อลบรายการ)</label>
            <input type="number" value={editQuantity} onChange={(e) => setEditQuantity(e.target.value)} className="form-input" required min="0" />
            <small className="form-hint">จำนวนเดิม: {editingLog?.quantity} ชิ้น</small>
          </div>
          <div className="form-actions">
            <button type="button" onClick={handleCloseEditModal} className="cancel-button">ยกเลิก</button>
            <button type="submit" className="save-button">{editQuantity === '0' ? 'ลบรายการ' : 'บันทึกการแก้ไข'}</button>
          </div>
        </form>
      </Modal>
    </div>
  ) : (
    <div className="dashboard-card">
      {error && <p className="error-message">{error}</p>}
      <MachineSelectGrid
        reports={activeReports}
        onSelect={report => setSelectedReport(report)}
        title="เลือกใบสั่งผลิตเพื่อตรวจสอบคุณภาพ"
      />
    </div>
  );

  return (
    <Box>
      {/* ── Persistent banner (visible on all tabs) ─────────────────────────── */}
      {pendingCount > 0 && activeTab !== 1 && (
        <Alert
          severity="warning"
          sx={{ mb: 1.5, fontWeight: 600 }}
          action={
            <Button size="small" color="inherit" onClick={() => setActiveTab(1)}>
              ดูรายการ
            </Button>
          }
        >
          🔔 มีคำขอตรวจสอบ Setup รอ QA อยู่ {pendingCount} รายการ
        </Alert>
      )}

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tabs value={activeTab} onChange={(_, v) => { setActiveTab(v); setSelectedReport(null); }}>
          <Tab label="NG บันทึก" />
          <Tab
            label={
              <Badge badgeContent={pendingCount || null} color="error" sx={{ '& .MuiBadge-badge': { right: -8, top: -2 } }}>
                ตรวจสอบ Setup
              </Badge>
            }
          />
        </Tabs>
      </Box>
      {activeTab === 0 && ngLogContent}
      {activeTab === 1 && <SetupInspectionTab />}
    </Box>
  );
};

export default QaDashboard;

import axiosInstance from './axios';

// ── Production Plan ────────────────────────────────────────────────

export const getPlansForDate = async (date) => {
  const response = await axiosInstance.get(`/production-plans/date/${date}`);
  return response.data;
};

export const getPlansForMachine = async (machineId, from, to) => {
  const response = await axiosInstance.get(`/production-plans/machine/${machineId}`, {
    params: { from, to },
  });
  return response.data;
};

export const getPlansForMonth = async (year, month) => {
  const response = await axiosInstance.get(`/production-plans/month/${year}/${month}`);
  return response.data;
};

export const getShiftSplit = async (planId) => {
  const response = await axiosInstance.get(`/production-plans/${planId}/shift-split`);
  return response.data;
};

export const createPlan = async (payload) => {
  const response = await axiosInstance.post('/production-plans/', payload);
  return response.data;
};

export const updatePlan = async (id, payload) => {
  const response = await axiosInstance.put(`/production-plans/${id}`, payload);
  return response.data;
};

// ── Sub-Lot ────────────────────────────────────────────────────────

export const getSubLotsForReport = async (reportId) => {
  const response = await axiosInstance.get(`/sub-lots/report/${reportId}`);
  return response.data;
};

export const countBoxes = async (reportId) => {
  const response = await axiosInstance.get(`/sub-lots/report/${reportId}/count`);
  return response.data;
};

export const confirmBox = async (payload) => {
  const response = await axiosInstance.post('/sub-lots/confirm-box', payload);
  return response.data;
};

export const markLabeled = async (id, zplRef) => {
  const response = await axiosInstance.put(`/sub-lots/${id}/labeled`, { zplRef });
  return response.data;
};

/**
 * Fetches the barcode image as a Blob and returns a temporary object URL.
 * Call URL.revokeObjectURL(url) when the component unmounts to free memory.
 */
export const getBarcodeBlob = async (id) => {
  const response = await axiosInstance.get(`/sub-lots/${id}/barcode`, { responseType: 'blob' });
  return URL.createObjectURL(response.data);
};

/** Look up a single sub-lot by its printed sub-lot number (barcode). */
export const getSubLotByNumber = async (subLotNumber) => {
  const response = await axiosInstance.get(`/sub-lots/by-number/${encodeURIComponent(subLotNumber)}`);
  return response.data;
};

// ── Excel Plan Import ─────────────────────────────────────────────

/**
 * Upload an Excel plan file. Returns ImportResult from the backend.
 * Sends multipart/form-data; factoryCode is optional.
 */
export const importPlan = async (file, factoryCode) => {
  const form = new FormData();
  form.append('file', file);
  if (factoryCode) form.append('factoryCode', factoryCode);
  const response = await axiosInstance.post('/production-plans/import', form);
  return response.data;
};

/** Latest import log entries, optionally filtered by factoryCode. */
export const getImportLogs = async (factoryCode) => {
  const response = await axiosInstance.get('/import-logs',
    { params: factoryCode ? { factoryCode } : undefined });
  return response.data;
};

// ── Machine Setup Job ─────────────────────────────────────────────

/** Pending setup jobs assigned (or unassigned) to a specific technician user. */
export const getPendingSetupJobs = async (userId) => {
  const response = await axiosInstance.get(`/setup-jobs/technician/${userId}/pending`);
  return response.data;
};

/** Trigger a scan for setup jobs in a date range (PC / Admin only). */
export const scanSetupJobs = async (from, to) => {
  const response = await axiosInstance.post('/setup-jobs/scan', null, { params: { from, to } });
  return response.data;
};

/** Assign a setup job to a technician. */
export const assignSetupJob = async (id, technicianUserId) => {
  const response = await axiosInstance.put(`/setup-jobs/${id}/assign`, { technicianUserId });
  return response.data;
};

/** Mark a setup job as started, recording the planned mold code. */
export const startSetup = async (id, moldCode) => {
  const params = moldCode ? { moldCode } : {};
  const response = await axiosInstance.put(`/setup-jobs/${id}/start`, null, { params });
  return response.data;
};

/**
 * Mark a setup job as completed with checklist data.
 * payload: { moldChanged, moldCodeFrom, moldCodeTo, tempAdjusted, cycleAdjusted, blowPinAligned, fpiPassed, notes }
 * Backend auto-creates a DowntimeEvent for OEE calculation.
 */
export const completeSetup = async (id, payload) => {
  const response = await axiosInstance.put(`/setup-jobs/${id}/complete`, payload);
  return response.data;
};

/** Skip a setup job with a reason (creates a SKIPPED record instead). */
export const skipSetup = async (id, skipReason) => {
  const response = await axiosInstance.put(`/setup-jobs/${id}/skip`, { skipReason });
  return response.data;
};

// ── Label Print ────────────────────────────────────────────────────

export const getZpl = async (id) => {
  const response = await axiosInstance.get(`/labels/sub-lots/${id}/zpl`, { responseType: 'text' });
  return response.data;
};

export const printLabel = async (id, printerTarget) => {
  const response = await axiosInstance.post(`/labels/sub-lots/${id}/print`, { printerTarget });
  return response.data;
};

// ── Setup Checklist ────────────────────────────────────────────────

export const getSetupTemplates = async (machineType) => {
  const params = machineType ? { machineType } : {};
  const response = await axiosInstance.get('/setup-checklist/templates', { params });
  return response.data;
};

export const getJobSteps = async (jobId) => {
  const response = await axiosInstance.get(`/setup-checklist/jobs/${jobId}/steps`);
  return response.data;
};

export const saveStepResults = async (jobId, steps) => {
  const response = await axiosInstance.post(`/setup-checklist/jobs/${jobId}/steps`, steps);
  return response.data;
};

export const uploadStepPhoto = async (jobId, templateId, file) => {
  const form = new FormData();
  form.append('file', file);
  const response = await axiosInstance.post(
    `/setup-checklist/jobs/${jobId}/steps/${templateId}/photo`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return response.data; // { filename }
};

export const getStepPhotoUrl = (filename) =>
  `${axiosInstance.defaults.baseURL}/setup-checklist/photos/${encodeURIComponent(filename)}`;

// ── Daily Blow Report ──────────────────────────────────────────────
export const fetchBlowDailyReport = async (reportId, date) => {
  const response = await axiosInstance.get(`/reports/blow-daily/${reportId}`, { params: { date } });
  return response.data;
};

// ── Pallet Assembly ────────────────────────────────────────────────

export const createPallet = async (payload) => {
  const response = await axiosInstance.post('/operator/pallets', payload);
  return response.data;
};

export const scanBoxIntoPallet = async (palletId, subLotNumber) => {
  const response = await axiosInstance.post(`/operator/pallets/${palletId}/scan`, { subLotNumber });
  return response.data;
};

export const removeBoxFromPallet = async (palletId, subLotId) => {
  const response = await axiosInstance.delete(`/operator/pallets/${palletId}/boxes/${subLotId}`);
  return response.data;
};

export const closePallet = async (palletId) => {
  const response = await axiosInstance.post(`/operator/pallets/${palletId}/close`);
  return response.data;
};

export const markPalletPrinted = async (palletId) => {
  const response = await axiosInstance.post(`/operator/pallets/${palletId}/print`);
  return response.data;
};

export const getPallet = async (palletId) => {
  const response = await axiosInstance.get(`/operator/pallets/${palletId}`);
  return response.data;
};

export const listOpenPallets = async () => {
  const response = await axiosInstance.get('/operator/pallets/open');
  return response.data;
};

export const listPalletsByDate = async (date, productId) => {
  const params = { date };
  if (productId) params.productId = productId;
  const response = await axiosInstance.get('/operator/pallets', { params });
  return response.data;
};

export const getPalletLabel = async (palletId) => {
  const response = await axiosInstance.get(`/operator/pallets/${palletId}/label`);
  return response.data;
};

export const rearrangePallet = async (palletId, newPalletNumber, reason) => {
  const response = await axiosInstance.post(`/operator/pallets/${palletId}/rearrange`, { newPalletNumber, reason });
  return response.data;
};

// ── Setup Activity Codes ───────────────────────────────────────────

export const getSetupActivityCodes = async () => {
  const response = await axiosInstance.get('/setup-activity-codes');
  return response.data;
};

export const createSetupActivityCode = async (payload) => {
  const response = await axiosInstance.post('/setup-activity-codes', payload);
  return response.data;
};

export const toggleSetupActivityCode = async (id, active) => {
  const response = await axiosInstance.put(`/setup-activity-codes/${id}/toggle`, null, { params: { active } });
  return response.data;
};

// ── Setup Time Log ─────────────────────────────────────────────────

export const getSetupTimeLogs = async (jobId) => {
  const response = await axiosInstance.get(`/setup-jobs/${jobId}/time-logs`);
  return response.data;
};

export const startTimeLog = async (jobId, activityCodeId, description, startTime) => {
  const response = await axiosInstance.post(`/setup-jobs/${jobId}/time-logs`, {
    activityCodeId,
    description: description || null,
    startTime: startTime || null,
  });
  return response.data;
};

export const endTimeLog = async (jobId, logId) => {
  const response = await axiosInstance.put(`/setup-jobs/${jobId}/time-logs/${logId}/end`);
  return response.data;
};

export const deleteTimeLog = async (jobId, logId) => {
  const response = await axiosInstance.delete(`/setup-jobs/${jobId}/time-logs/${logId}`);
  return response.data;
};

export const endAllTimeLogs = async (jobId) => {
  const response = await axiosInstance.put(`/setup-jobs/${jobId}/time-logs/end-all`);
  return response.data;
};

export const updateTimeLogDescription = async (jobId, logId, description) => {
  const response = await axiosInstance.patch(`/setup-jobs/${jobId}/time-logs/${logId}`, { description });
  return response.data;
};

// ── Mold ──────────────────────────────────────────────────────────

/** Active molds filtered by productId (strict 1:1), falling back to machineType. */
export const getMoldsForSetup = async (machineType, productId) => {
  const params = {};
  if (productId) params.productId = productId;
  else if (machineType) params.machineType = machineType;
  const response = await axiosInstance.get('/setup-jobs/molds', { params });
  return response.data;
};

/** List all photos uploaded for a setup job. Returns [{id, filename, url, uploadedBy, uploadedAt}]. */
export const getSetupJobPhotos = async (jobId) => {
  const response = await axiosInstance.get(`/setup-jobs/${jobId}/photos`);
  return response.data;
};

/** Upload a photo for a setup job, optionally linked to a time-log or QA inspection. */
export const uploadSetupJobPhoto = async (jobId, file, timeLogId = null, qaInspectionId = null) => {
  const form = new FormData();
  form.append('file', file);
  const params = {};
  if (timeLogId) params.timeLogId = timeLogId;
  if (qaInspectionId) params.qaInspectionId = qaInspectionId;
  const response = await axiosInstance.post(`/setup-jobs/${jobId}/photos`, form, { params });
  return response.data;
};

/** Delete a photo from a setup job. */
export const deleteSetupJobPhoto = async (jobId, photoId) => {
  await axiosInstance.delete(`/setup-jobs/${jobId}/photos/${photoId}`);
};

// ── Setup QA Inspection ────────────────────────────────────────────────────

/** Create or return existing PENDING QA inspection for a setup job. */
export const requestSetupQaInspection = async (jobId, timeLogId = null) => {
  const params = timeLogId ? { timeLogId } : {};
  const response = await axiosInstance.post(`/setup-jobs/${jobId}/qa-request`, null, { params });
  return response.data;
};

/** Get ALL QA inspections for a job, keyed by timeLogId. Returns {} if none. */
export const getAllSetupQaInspectionsForJob = async (jobId) => {
  try {
    const response = await axiosInstance.get(`/setup-jobs/${jobId}/qa-inspections`);
    const map = {};
    (response.data || []).forEach(insp => { if (insp.timeLogId) map[insp.timeLogId] = insp; });
    return map;
  } catch {
    return {};
  }
};

/** Get latest QA inspection record for a job. Returns null if none. */
export const getSetupQaInspectionForJob = async (jobId) => {
  try {
    const response = await axiosInstance.get(`/setup-jobs/${jobId}/qa-inspection`);
    return response.status === 204 ? null : response.data;
  } catch {
    return null;
  }
};

/** List setup QA inspections by status (default PENDING). QA role only. */
export const getSetupQaInspections = async (status = 'PENDING') => {
  const response = await axiosInstance.get('/qa/setup-inspections', { params: { status } });
  return response.data;
};

/** QA accepts a setup inspection (PENDING → ACCEPTED, starts timer). */
export const acceptSetupQaInspection = async (inspectionId) => {
  const response = await axiosInstance.post(`/qa/setup-inspections/${inspectionId}/accept`);
  return response.data;
};

/** QA responds to a setup inspection (pass/fail). */
export const respondSetupQaInspection = async (inspectionId, pass, failReasons, notes, rejectReasonCategory = null) => {
  const response = await axiosInstance.put(`/qa/setup-inspections/${inspectionId}/respond`, {
    pass, failReasons, notes, rejectReasonCategory,
  });
  return response.data;
};

/** List active QA reject reason categories. */
export const getQaRejectReasons = async (category = null) => {
  const params = category ? { category } : {};
  const response = await axiosInstance.get('/qa/reject-reasons', { params });
  return response.data;
};

/** Current mold installed on the machine linked to a setup job. Returns null if none. */
export const getCurrentMoldForJob = async (jobId) => {
  try {
    const response = await axiosInstance.get(`/setup-jobs/${jobId}/current-mold`);
    return response.status === 204 ? null : response.data;
  } catch {
    return null;
  }
};

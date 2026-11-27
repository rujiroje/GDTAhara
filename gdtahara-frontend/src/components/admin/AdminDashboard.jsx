// =================================================================
// File: src/components/admin/AdminDashboard.jsx (ไฟล์ใหม่-ฉบับเต็ม)
// =================================================================
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';


// --- Shared Components ---
const Modal = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;
    return ( <div className="modal-overlay"> <div className="modal-content"> <div className="modal-header"> <h3>{title}</h3> <button onClick={onClose} className="modal-close-button">&times;</button> </div> <div className="modal-body">{children}</div> </div> </div> );
};


// --- Sub-Components for AdminDashboard ---

const DataForm = ({ item, type, onSave, onCancel }) => {
    const [formData, setFormData] = useState(item || {});
    // Dynamic roles for user management (fallback included)
    const fallbackRoles = ['DataAdmin', 'Production Control', 'Shift Leader', 'Operator', 'Technician', 'QA', 'CM Operator', 'Management', 'Document'];
    const [roles, setRoles] = useState(fallbackRoles);

    useEffect(() => { setFormData(item || {}); }, [item]);

    // Fetch roles from backend when managing users to avoid hard-coded drift
    useEffect(() => {
        if (type === 'users') {
            api.get('/admin/roles')
                .then(res => {
                    if (Array.isArray(res.data) && res.data.length) {
                        // Deduplicate and keep stable order by fallback baseline
                        const apiRoles = Array.from(new Set(res.data.map(r => String(r))));
                        const merged = [...new Set([...apiRoles, ...fallbackRoles])];
                        setRoles(merged);
                    }
                })
                .catch(() => {
                    // keep fallback roles silently
                });
        }
    }, [type]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(formData);
    };

    const renderFields = () => {
        switch (type) {
            case 'products':
                return <>
                    <div className="form-grid">
                        <div className="form-group"><label className="form-label">Product Code</label><input name="productCode" value={formData.productCode || ''} onChange={handleChange} className="form-input" required /></div>
                        <div className="form-group"><label className="form-label">Product Name</label><input name="productName" value={formData.productName || ''} onChange={handleChange} className="form-input" required /></div>
                        <div className="form-group"><label className="form-label">Qty/Box</label><input name="qtyPerBox" type="number" value={formData.qtyPerBox || ''} onChange={handleChange} className="form-input" /></div>
                        <div className="form-group">
                            <label className="form-label">Label Variant (ประเภทฉลาก)</label>
                            <select name="labelVariant" value={formData.labelVariant || ''} onChange={handleChange} className="form-input">
                                <option value="">Standard (ปกติ)</option>
                                <option value="EXPORT">EXPORT (ส่งออกต่างประเทศ)</option>
                            </select>
                        </div>
                    </div>
                </>;
            case 'machines':
                return <>
                    <div className="form-group"><label className="form-label">Machine Code</label><input name="machineCode" value={formData.machineCode || ''} onChange={handleChange} className="form-input" required /></div>
                    <div className="form-group"><label className="form-label">Machine Name</label><input name="machineName" value={formData.machineName || ''} onChange={handleChange} className="form-input" /></div>
                    <div className="form-group">
                        <label className="form-label">Machine Type</label>
                        <select name="machineType" value={formData.machineType || ''} onChange={handleChange} className="form-input">
                            <option value="">-- ไม่ระบุ --</option>
                            <option value="TAHARA">TAHARA</option>
                            <option value="ASB">ASB</option>
                        </select>
                    </div>
                </>;
            case 'ng-types': {
                 const ngCategories = ['Operator', 'Technician', 'QA', 'Shift Leader'];
                 return <>
                    <div className="form-group"><label className="form-label">NG Code</label><input name="ngCode" value={formData.ngCode || ''} onChange={handleChange} className="form-input" required /></div>
                    <div className="form-group"><label className="form-label">Description</label><input name="ngDescriptionTh" value={formData.ngDescriptionTh || ''} onChange={handleChange} className="form-input" /></div>
                    <div className="form-group">
                        <label className="form-label">Category</label>
                        <select name="ngType" value={formData.ngType || ''} onChange={handleChange} className="form-input" required>
                            <option value="" disabled>-- กรุณาเลือก Category --</option>
                            {ngCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Machine Type</label>
                        <select name="machineType" value={formData.machineType || ''} onChange={handleChange} className="form-input">
                            <option value="">-- ทุกเครื่อง (ไม่ระบุ) --</option>
                            <option value="TAHARA">TAHARA</option>
                            <option value="ASB">ASB</option>
                        </select>
                    </div>
                </>; }
             case 'parameter-checklists':
                return <>
                    <div className="form-grid">
                        <div className="form-group"><label className="form-label">Machine Type (e.g., RBL)</label><input name="machineType" value={formData.machineType || ''} onChange={handleChange} className="form-input" required /></div>
                        <div className="form-group"><label className="form-label">Item Name</label><input name="itemName" value={formData.itemName || ''} onChange={handleChange} className="form-input" required /></div>
                        <div className="form-group"><label className="form-label">Standard Value</label><input name="standardValue" value={formData.standardValue || ''} onChange={handleChange} className="form-input" /></div>
                        <div className="form-group"><label className="form-label">Unit</label><input name="unit" value={formData.unit || ''} onChange={handleChange} className="form-input" /></div>
                    </div>
                </>;
            case 'templates':
                return <>
                    <div className="form-group"><label className="form-label">ลำดับ (Step Order)</label><input name="stepOrder" type="number" min="1" value={formData.stepOrder || ''} onChange={handleChange} className="form-input" required /></div>
                    <div className="form-group"><label className="form-label">ชื่อขั้นตอน (Label)</label><input name="label" value={formData.label || ''} onChange={handleChange} className="form-input" required /></div>
                    <div className="form-group">
                        <label className="form-label">Machine Type</label>
                        <select name="machineType" value={formData.machineType || ''} onChange={handleChange} className="form-input">
                            <option value="">-- ทุกเครื่อง (ไม่ระบุ) --</option>
                            <option value="TAHARA">TAHARA</option>
                            <option value="ASB">ASB</option>
                        </select>
                    </div>
                    <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input type="checkbox" id="tpl-required" checked={!!formData.required}
                            onChange={(e) => setFormData(prev => ({ ...prev, required: e.target.checked }))} />
                        <label htmlFor="tpl-required" className="form-label" style={{ margin: 0 }}>บังคับทำ (Required)</label>
                    </div>
                    <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input type="checkbox" id="tpl-active" checked={formData.active !== false}
                            onChange={(e) => setFormData(prev => ({ ...prev, active: e.target.checked }))} />
                        <label htmlFor="tpl-active" className="form-label" style={{ margin: 0 }}>ใช้งาน (Active)</label>
                    </div>
                </>;
            default: { // users
                const isNewUser = !item?.id;
                return <>
                    <div className="form-group"><label className="form-label">Username</label><input name="username" value={formData.username || ''} onChange={handleChange} className="form-input" required /></div>
                    {isNewUser && (
                         <div className="form-group"><label className="form-label">Password</label><input name="password" type="password" value={formData.password || ''} onChange={handleChange} className="form-input" required /></div>
                    )}
                    <div className="form-group">
                        <label className="form-label">Role</label>
                        <select name="role" value={formData.role || ''} onChange={handleChange} className="form-input" required>
                            <option value="" disabled>-- กรุณาเลือก Role --</option>
                            {roles.map(role => <option key={role} value={role}>{role}</option>)}
                        </select>
                    </div>
                </>; }
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            {renderFields()}
            <div className="form-actions">
                <button type="button" onClick={onCancel} className="cancel-button">ยกเลิก</button>
                <button type="submit" className="save-button">บันทึก</button>
            </div>
        </form>
    );
};

const ResetPasswordForm = ({ userId, onSave, onCancel }) => {
    const [newPassword, setNewPassword] = useState('');
    const handleSubmit = (e) => { e.preventDefault(); onSave(userId, newPassword); };
    return (
        <form onSubmit={handleSubmit}>
            <div className="form-group">
                <label className="form-label">New Password</label>
                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="form-input" required minLength="6" />
            </div>
            <div className="form-actions">
                <button type="button" onClick={onCancel} className="cancel-button">ยกเลิก</button>
                <button type="submit" className="save-button">บันทึกรหัสผ่านใหม่</button>
            </div>
        </form>
    );
};

const CrudTable = ({ title, columns, endpoint }) => {
    const [data, setData] = useState([]);
    const [error, setError] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [isResetPasswordModalOpen, setResetPasswordModalOpen] = useState(false);
    const [currentItemId, setCurrentItemId] = useState(null);

    // Strip query params for mutation endpoints (PUT/POST/DELETE don't need them)
    const mutationBase = endpoint.split('?')[0];

    const fetchData = async () => {
        try {
            setError('');
            const response = await api.get(endpoint);
            setData(response.data);
        } catch (err) { setError(`ไม่สามารถดึงข้อมูล ${title} ได้`); }
    };

    useEffect(() => { fetchData(); }, [endpoint]);

    const handleOpenModal = (item = null) => { setEditingItem(item); setIsModalOpen(true); };
    const handleCloseModal = () => { setIsModalOpen(false); setEditingItem(null); };
    const handleOpenResetPasswordModal = (id) => { setCurrentItemId(id); setResetPasswordModalOpen(true); };
    const handleCloseResetPasswordModal = () => { setResetPasswordModalOpen(false); setCurrentItemId(null); };

    const handleSave = async (formData) => {
        try {
            if (formData.id) { await api.put(`${mutationBase}/${formData.id}`, formData); }
            else { await api.post(mutationBase, formData); }
            fetchData();
            handleCloseModal();
        } catch (err) { alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล'); }
    };

    const handleDelete = async (id) => {
        if (window.confirm('คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลนี้?')) {
            try { await api.delete(`${mutationBase}/${id}`); fetchData(); }
            catch (err) { alert('เกิดข้อผิดพลาดในการลบข้อมูล'); }
        }
    };
    
    const handleResetPassword = async (userId, newPassword) => {
        try {
            await api.post(`${mutationBase}/${userId}/reset-password`, { newPassword });
            handleCloseResetPasswordModal();
            alert('รีเซ็ตรหัสผ่านสำเร็จ!');
        } catch (err) { alert('เกิดข้อผิดพลาดในการรีเซ็ตรหัสผ่าน'); }
    };

    return (
        <div>
            <div className="table-header">
                <h3>{title}</h3>
                <button className="add-button" onClick={() => handleOpenModal()}>เพิ่มข้อมูลใหม่</button>
            </div> 
            {error && <p className="error-message">{error}</p>}
            <div className="data-table-container">
                <table className="data-table">
                    <thead><tr>{columns.map(col => <th key={col.key}>{col.label}</th>)}<th>Actions</th></tr></thead>
                    <tbody>
                        {data.map(item => (
                            <tr key={item.id}>
                                {columns.map(col => <td key={col.key}>{item[col.key]}</td>)}
                                <td className="actions-cell">
                                    <button className="edit-button" onClick={() => handleOpenModal(item)}>แก้ไข</button>
                                    {endpoint === '/admin/users' && (<button className="reset-pw-button" onClick={() => handleOpenResetPasswordModal(item.id)}>รีเซ็ตรหัสผ่าน</button>)}
                                    <button className="delete-button" onClick={() => handleDelete(item.id)}>ลบ</button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={editingItem ? `แก้ไข ${title}` : `เพิ่ม ${title}`}>
                <DataForm item={editingItem} type={mutationBase.split('/').pop()} onSave={handleSave} onCancel={handleCloseModal} />
            </Modal>
            <Modal isOpen={isResetPasswordModalOpen} onClose={handleCloseResetPasswordModal} title="รีเซ็ตรหัสผ่าน">
                <ResetPasswordForm userId={currentItemId} onSave={handleResetPassword} onCancel={handleCloseResetPasswordModal} />
            </Modal>
        </div>
    );
};
const ImportData = () => {
    const [file, setFile] = useState(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [currentUpload, setCurrentUpload] = useState('');

    const handleFileChange = (e, type) => { setFile({ file: e.target.files[0], type }); };

    const handleUpload = async () => {
        if (!file) { setError('กรุณาเลือกไฟล์ก่อน'); return; }
        setLoading(true);
        setCurrentUpload(file.type);
        setError('');
        setMessage('');
        const formData = new FormData();
        formData.append('file', file.file);
        try {
            const response = await api.post(`/import/${file.type}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            // Handle both string and object responses
            const message = typeof response.data === 'string' ? response.data : 
                           response.data?.message || 'นำเข้าข้อมูลสำเร็จ';
            setMessage(message);
        } catch (err) {
            // Handle error object from Backend
            const errorData = err.response?.data;
            let errorMessage;
            if (typeof errorData === 'string') {
                errorMessage = errorData;
            } else if (errorData?.error) {
                errorMessage = errorData.error;
            } else if (errorData?.message) {
                errorMessage = errorData.message;
            } else {
                errorMessage = 'เกิดข้อผิดพลาดในการนำเข้าข้อมูล';
            }
            setError(errorMessage);
        }
        setLoading(false);
        setCurrentUpload('');
        setFile(null);
    };

    const Uploader = ({ type, label }) => (
        <div className="uploader-section">
            <h4>{label}</h4>
            <input type="file" onChange={(e) => handleFileChange(e, type)} accept=".csv" />
            <button onClick={handleUpload} disabled={loading || !file || file.type !== type} className="import-button">
                {loading && currentUpload === type ? 'กำลังนำเข้า...' : `นำเข้า ${label}`}
            </button>
        </div>
    );

    return (
        <div>
            <h3 className="dashboard-title" style={{fontSize: '1.25rem'}}>นำเข้าข้อมูลหลัก (Master Data)</h3>
            <p>เลือกไฟล์ CSV ที่ต้องการนำเข้า (ระบบจะข้ามข้อมูลที่มีรหัสซ้ำกับของเดิม)</p>
            {message && <div className="success-message">{message}</div>}
            {error && <div className="error-message">{error}</div>}
            <div className="import-container">
                <Uploader type="machines" label="ข้อมูลเครื่องจักร (Machine.csv)" />
                <Uploader type="ng-types" label="ข้อมูลประเภทของเสีย (NG.csv)" />
                <Uploader type="products" label="ข้อมูลผลิตภัณฑ์ (Product.csv)" />
                <Uploader type="materials" label="ข้อมูลวัตถุดิบ (Material.csv)" />
            </div>
        </div>
    );
};

// --- Mold Master Panel (Import / Export / Table / Edit) ---
const MoldMasterPanel = () => {
    const [molds, setMolds] = useState([]);
    const [products, setProducts] = useState([]);
    const [file, setFile] = useState(null);
    const [importing, setImporting] = useState(false);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');
    const [errors, setErrors] = useState([]);
    const [editMold, setEditMold] = useState(null);
    const [saving, setSaving] = useState(false);
    const [editErr, setEditErr] = useState('');
    const [missingProducts, setMissingProducts] = useState([]);

    const fetchMolds = () => {
        api.get('/admin/molds').then(r => setMolds(r.data)).catch(() => {});
    };

    useEffect(() => {
        fetchMolds();
        api.get('/admin/products').then(r => setProducts(r.data)).catch(() => {});
    }, []);

    const downloadBlob = (res, filename) => {
        const url = URL.createObjectURL(new Blob([res.data]));
        const a = document.createElement('a');
        a.href = url; a.download = filename; a.click();
        URL.revokeObjectURL(url);
    };

    const handleExport = () => {
        api.get('/admin/molds/export', { responseType: 'blob' })
            .then(r => downloadBlob(r, 'mold_master.csv'))
            .catch(() => setErr('ไม่สามารถ Export ได้'));
    };

    const handleTemplate = () => {
        api.get('/admin/molds/template', { responseType: 'blob' })
            .then(r => downloadBlob(r, 'mold_master_template.csv'))
            .catch(() => setErr('ไม่สามารถดาวน์โหลด Template ได้'));
    };

    const handleImport = async () => {
        if (!file) return;
        setImporting(true); setMsg(''); setErr(''); setErrors([]); setMissingProducts([]);
        const fd = new FormData();
        fd.append('file', file);
        try {
            const r = await api.post('/import/molds', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            const d = r.data;
            setMsg(typeof d === 'string' ? d : d?.message || 'นำเข้าสำเร็จ');
            if (d?.errors?.length) setErrors(d.errors);
            if (d?.missingProductCodes?.length) setMissingProducts(d.missingProductCodes);
            fetchMolds();
        } catch (e) {
            const d = e.response?.data;
            setErr(typeof d === 'string' ? d : d?.error || d?.message || 'เกิดข้อผิดพลาด');
        }
        setImporting(false); setFile(null);
    };

    const openEdit = (mold) => { setEditMold({ ...mold }); setEditErr(''); };
    const handleEditChange = (field, value) => setEditMold(prev => ({ ...prev, [field]: value }));

    const handleSave = async () => {
        if (!editMold) return;
        setSaving(true); setEditErr('');
        const prod = products.find(p => p.productCode === editMold.productCode);
        const dto = {
            id: editMold.id,
            moldCode: editMold.moldCode,
            moldName: editMold.moldName || editMold.moldCode,
            moldNameEn: editMold.moldNameEn || null,
            machineType: editMold.machineType || null,
            productId: prod ? prod.id : null,
            productCode: editMold.productCode || null,
            moldType: editMold.moldType || null,
            standardCavityCount: editMold.standardCavityCount ? parseInt(editMold.standardCavityCount) : null,
            standardCavityNo: editMold.standardCavityNo || null,
            workCavityCount: editMold.workCavityCount ? parseInt(editMold.workCavityCount) : null,
            workCavityNo: editMold.workCavityNo || null,
            isActive: editMold.isActive !== false,
            description: editMold.description || null,
        };
        try {
            await api.put(`/admin/molds/${editMold.id}`, dto);
            setEditMold(null);
            fetchMolds();
        } catch (e) {
            const d = e.response?.data;
            setEditErr(typeof d === 'string' ? d : d?.error || d?.message || 'บันทึกไม่สำเร็จ');
        }
        setSaving(false);
    };

    const handleToggleActive = async (mold) => {
        const action = mold.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน';
        if (!window.confirm(`ยืนยัน${action} "${mold.moldCode}"?`)) return;
        try {
            if (mold.isActive) {
                await api.delete(`/admin/molds/${mold.id}`);
            } else {
                const prod = products.find(p => p.productCode === mold.productCode);
                await api.put(`/admin/molds/${mold.id}`, { ...mold, productId: prod ? prod.id : mold.productId, isActive: true });
            }
            fetchMolds();
        } catch (e) { setErr('ดำเนินการไม่สำเร็จ'); }
    };

    const cols = [
        { k: 'moldCode', l: 'รหัส Mold' }, { k: 'moldName', l: 'ชื่อ (TH)' },
        { k: 'productCode', l: 'Product' }, { k: 'machineType', l: 'Machine Type' },
        { k: 'moldType', l: 'Mold Type' }, { k: 'workCavityCount', l: 'Work Cavity' },
        { k: 'workCavityNo', l: 'หมายเลข Cavity' }, { k: 'isActive', l: 'Active' },
    ];

    return (
        <div>
            <div className="table-header">
                <h3>Mold Master</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button className="add-button" onClick={handleTemplate}>⬇ Template CSV</button>
                    <button className="add-button" onClick={handleExport}>⬇ Export CSV</button>
                </div>
            </div>

            {/* Import Section */}
            <div style={{ background: 'var(--import-bg,#f4f8ff)', border: '1px solid #c5d9f1',
                          borderRadius: 8, padding: '12px 16px', marginBottom: 16 }}>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>📥 นำเข้าข้อมูล Mold (CSV)</div>
                {msg && <div className="success-message" style={{ marginBottom: 8 }}>{msg}</div>}
                {err && <div className="error-message" style={{ marginBottom: 8 }}>{err}</div>}
                {missingProducts.length > 0 && (
                    <div style={{ background: '#fff8e1', border: '1px solid #f9a825', borderRadius: 6,
                                  padding: '10px 14px', marginBottom: 8, fontSize: '0.9em' }}>
                        <div style={{ fontWeight: 600, color: '#e65100', marginBottom: 6 }}>
                            ⚠️ Product Code {missingProducts.length} รายการไม่พบในระบบ — Mold เหล่านี้ถูกนำเข้าแล้วแต่ยังไม่ได้ผูก Product
                        </div>
                        <div style={{ color: '#5d4037', marginBottom: 6 }}>
                            <strong>Product ที่ขาด:</strong>{' '}
                            {missingProducts.map((p, i) => (
                                <span key={i} style={{ background: '#ffcc02', borderRadius: 3, padding: '1px 6px', marginRight: 4, fontFamily: 'monospace' }}>{p}</span>
                            ))}
                        </div>
                        <div style={{ color: '#5d4037' }}>
                            <strong>ขั้นตอนถัดไป:</strong> ไปที่แท็บ <strong>"ผลิตภัณฑ์"</strong> เพื่อเพิ่ม Product เหล่านี้ก่อน
                            แล้วกลับมา import ใหม่ หรือกด <strong>"แก้ไข"</strong> ที่ Mold แต่ละรายการเพื่อเลือก Product ที่ถูกต้อง
                        </div>
                    </div>
                )}
                {errors.length > 0 && (
                    <details style={{ marginBottom: 8, fontSize: '0.85em', color: '#a00' }}>
                        <summary>รายละเอียดข้อผิดพลาดอื่นๆ ({errors.length} รายการ)</summary>
                        <ul style={{ margin: '4px 0 0 20px' }}>
                            {errors.map((e, i) => <li key={i}>{e}</li>)}
                        </ul>
                    </details>
                )}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input type="file" accept=".csv"
                           onChange={e => { setFile(e.target.files[0]); setMsg(''); setErr(''); setErrors([]); setMissingProducts([]); }} />
                    <button className="import-button" disabled={!file || importing} onClick={handleImport}>
                        {importing ? 'กำลังนำเข้า...' : 'นำเข้า'}
                    </button>
                </div>
                <div style={{ fontSize: '0.78em', color: '#666', marginTop: 6 }}>
                    คอลัมน์: moldCode, moldName, moldNameEn, machineType, productCode, moldType,
                    standardCavityCount, standardCavityNo, workCavityCount, workCavityNo, isActive, description
                </div>
            </div>

            {/* Table */}
            <div className="data-table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            {cols.map(c => <th key={c.k}>{c.l}</th>)}
                            <th>จัดการ</th>
                        </tr>
                    </thead>
                    <tbody>
                        {molds.length === 0
                            ? <tr><td colSpan={cols.length + 1} style={{ textAlign: 'center', color: '#999' }}>ไม่มีข้อมูล</td></tr>
                            : molds.map(m => (
                                <tr key={m.id} style={{ opacity: m.isActive === false ? 0.45 : 1 }}>
                                    {cols.map(c => <td key={c.k}>{String(m[c.k] ?? '')}</td>)}
                                    <td style={{ whiteSpace: 'nowrap' }}>
                                        <button className="edit-button" onClick={() => openEdit(m)}>แก้ไข</button>
                                        {' '}
                                        <button
                                            className={m.isActive ? 'delete-button' : 'add-button'}
                                            style={{ fontSize: '0.8em', padding: '3px 8px' }}
                                            onClick={() => handleToggleActive(m)}
                                        >{m.isActive ? 'ปิด' : 'เปิด'}</button>
                                    </td>
                                </tr>
                            ))
                        }
                    </tbody>
                </table>
            </div>

            {/* Edit Modal */}
            {editMold && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setEditMold(null); }}>
                    <div className="modal-content" style={{ maxWidth: 620, width: '95%' }}>
                        <div className="modal-header">
                            <h3>แก้ไข Mold: {editMold.moldCode}</h3>
                            <button onClick={() => setEditMold(null)} className="modal-close-button">&times;</button>
                        </div>
                        <div className="modal-body">
                            {editErr && <div className="error-message" style={{ marginBottom: 12 }}>{editErr}</div>}
                            <div className="form-grid">
                                <div className="form-group">
                                    <label className="form-label">รหัส Mold</label>
                                    <input className="form-input" value={editMold.moldCode || ''} disabled />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">ชื่อ (TH)</label>
                                    <input className="form-input" value={editMold.moldName || ''} onChange={e => handleEditChange('moldName', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">ชื่อ (EN)</label>
                                    <input className="form-input" value={editMold.moldNameEn || ''} onChange={e => handleEditChange('moldNameEn', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Machine Type</label>
                                    <select className="form-input" value={editMold.machineType || ''} onChange={e => handleEditChange('machineType', e.target.value)}>
                                        <option value="">-- เลือก --</option>
                                        {['BLOW','STRETCH','COMMON'].map(t => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Product Code</label>
                                    <select className="form-input" value={editMold.productCode || ''} onChange={e => handleEditChange('productCode', e.target.value)}>
                                        <option value="">-- ไม่ระบุ --</option>
                                        {products.map(p => <option key={p.id} value={p.productCode}>{p.productCode} - {p.productName}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Mold Type</label>
                                    <input className="form-input" value={editMold.moldType || ''} onChange={e => handleEditChange('moldType', e.target.value)} placeholder="เช่น BLOW" />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Work Cavity Count</label>
                                    <input className="form-input" type="number" min="1" value={editMold.workCavityCount ?? ''} onChange={e => handleEditChange('workCavityCount', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Work Cavity No.</label>
                                    <input className="form-input" value={editMold.workCavityNo || ''} onChange={e => handleEditChange('workCavityNo', e.target.value)} placeholder="เช่น 1-1,1-2,2-1,2-2" />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Std Cavity Count</label>
                                    <input className="form-input" type="number" min="1" value={editMold.standardCavityCount ?? ''} onChange={e => handleEditChange('standardCavityCount', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Std Cavity No.</label>
                                    <input className="form-input" value={editMold.standardCavityNo || ''} onChange={e => handleEditChange('standardCavityNo', e.target.value)} placeholder="เช่น 1-1,1-2,2-1,2-2" />
                                </div>
                            </div>
                            <div className="form-group" style={{ marginTop: 10 }}>
                                <label className="form-label">คำอธิบาย</label>
                                <input className="form-input" value={editMold.description || ''} onChange={e => handleEditChange('description', e.target.value)} />
                            </div>
                            <div style={{ marginTop: 10 }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                                    <input type="checkbox" checked={editMold.isActive !== false} onChange={e => handleEditChange('isActive', e.target.checked)} />
                                    <span className="form-label" style={{ margin: 0 }}>เปิดใช้งาน (Active)</span>
                                </label>
                            </div>
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
                                <button className="cancel-button" onClick={() => setEditMold(null)}>ยกเลิก</button>
                                <button className="save-button" onClick={handleSave} disabled={saving}>
                                    {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- Main Admin Component ---
const AdminDashboard = () => {
    const [activeTab, setActiveTab] = useState('users');
    const userColumns = [{ key: 'id', label: 'ID' }, { key: 'username', label: 'Username' }, { key: 'role', label: 'Role' }];
    const productColumns = [{ key: 'id', label: 'ID' }, { key: 'productCode', label: 'Product Code' }, { key: 'productName', label: 'Product Name' }, { key: 'labelVariant', label: 'Label Variant' }];
    const machineColumns = [{ key: 'id', label: 'ID' }, { key: 'machineCode', label: 'Machine Code' }, { key: 'machineName', label: 'Machine Name' }, { key: 'machineType', label: 'Type' }];
    const ngTypeColumns = [{ key: 'id', label: 'ID' }, { key: 'ngCode', label: 'NG Code' }, { key: 'ngDescriptionTh', label: 'Description' }, { key: 'ngType', label: 'Category' }, { key: 'machineType', label: 'Machine Type' }];
    const materialColumns = [ { key: 'id', label: 'ID' }, { key: 'materialCode', label: 'Material Code' }, { key: 'materialName', label: 'Material Name' }, { key: 'materialType', label: 'Type' }, { key: 'unit', label: 'Unit' } ];
    const setupTemplateColumns = [ { key: 'id', label: 'ID' }, { key: 'stepOrder', label: 'ลำดับ' }, { key: 'label', label: 'ชื่อขั้นตอน' }, { key: 'machineType', label: 'Machine Type' }, { key: 'required', label: 'บังคับ' }, { key: 'active', label: 'Active' } ];


    return (
        <div className="dashboard-card">
            <h2 className="dashboard-title">จัดการข้อมูลหลัก (Master Data)</h2>
            <div className="tabs">
                <button onClick={() => setActiveTab('users')} className={activeTab === 'users' ? 'active' : ''}>ผู้ใช้งาน</button>
                <button onClick={() => setActiveTab('products')} className={activeTab === 'products' ? 'active' : ''}>ผลิตภัณฑ์</button>
                <button onClick={() => setActiveTab('machines')} className={activeTab === 'machines' ? 'active' : ''}>เครื่องจักร</button>
                <button onClick={() => setActiveTab('materials')} className={activeTab === 'materials' ? 'active' : ''}>วัตถุดิบ</button>
                <button onClick={() => setActiveTab('ngTypes')} className={activeTab === 'ngTypes' ? 'active' : ''}>ประเภทของเสีย</button>
                <button onClick={() => setActiveTab('setupTemplates')} className={activeTab === 'setupTemplates' ? 'active' : ''}>ขั้นตอน Setup</button>
                <button onClick={() => setActiveTab('molds')} className={activeTab === 'molds' ? 'active' : ''}>Mold Master</button>
                <button onClick={() => setActiveTab('import')} className={activeTab === 'import' ? 'active' : ''}>นำเข้าข้อมูล</button>
            </div>
            <div className="tab-content">
                {activeTab === 'users' && <CrudTable title="ผู้ใช้งานระบบ" columns={userColumns} endpoint="/admin/users" />}
                {activeTab === 'products' && <CrudTable title="ผลิตภัณฑ์" columns={productColumns} endpoint="/admin/products" />}
                {activeTab === 'machines' && <CrudTable title="เครื่องจักร" columns={machineColumns} endpoint="/admin/machines" />}
                {activeTab === 'materials' && <CrudTable title="วัตถุดิบ" columns={materialColumns} endpoint="/admin/materials" />}
                {activeTab === 'ngTypes' && <CrudTable title="ประเภทของเสีย" columns={ngTypeColumns} endpoint="/admin/ng-types" />}
                {activeTab === 'setupTemplates' && <CrudTable title="ขั้นตอน Setup Checklist" columns={setupTemplateColumns} endpoint="/setup-checklist/templates?includeInactive=true" />}
                {activeTab === 'molds' && <MoldMasterPanel />}
                {activeTab === 'import' && <ImportData />}
            </div>
        </div>
    );
};

export default AdminDashboard;
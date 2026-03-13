// --- API Service via Fetch ---
const API_URL = 'http://localhost:3000/api';

async function apiCall(endpoint, method = 'GET', body = null) {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('token');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const config = { method, headers };
    if (body) config.body = JSON.stringify(body);

    const res = await fetch(`${API_URL}${endpoint}`, config);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error en la petición');
    return data;
}

// --- Utils ---
function formatDate(isoString) {
    if (!isoString) return '';
    return new Date(isoString).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// --- UI Utilities (Toasts & Loading) ---
function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // SVG icons based on type
    const iconSvg = type === 'success' 
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';

    toast.innerHTML = `<div class="toast-icon">${iconSvg}</div><div class="toast-msg">${message}</div>`;
    container.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
        toast.classList.remove('show');
        toast.classList.add('hiding');
        setTimeout(() => toast.remove(), 400); 
    }, 3000);
}

function setBtnLoading(btnElement, isLoading) {
    if (!btnElement) return;
    if (isLoading) {
        if (!btnElement.dataset.textBackup) btnElement.dataset.textBackup = btnElement.innerHTML;
        btnElement.classList.add('loading');
        btnElement.disabled = true;
    } else {
        btnElement.classList.remove('loading');
        btnElement.disabled = false;
        if (btnElement.dataset.textBackup) btnElement.innerHTML = btnElement.dataset.textBackup;
    }
}

// --- Auth Handling (index.html) ---
if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/') {
    
    document.getElementById('registerForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        setBtnLoading(btn, true);

        const data = {
            nombre: document.getElementById('regNombre').value,
            apellido: document.getElementById('regApellido').value,
            departamento: document.getElementById('regDepartamento').value,
            email: document.getElementById('regEmail').value,
            contrasena: document.getElementById('regPassword').value,
        };

        try {
            await apiCall('/auth/register', 'POST', data);
            showToast('Registro exitoso. Ahora puedes iniciar sesión.', 'success');
            document.getElementById('registerForm').reset();
            setTimeout(() => document.getElementById('showLogin').click(), 2000);
        } catch (error) {
            showToast(error.message, 'error');
        } finally {
            setBtnLoading(btn, false);
        }
    });

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        setBtnLoading(btn, true);

        try {
            const data = await apiCall('/auth/login', 'POST', {
                email: document.getElementById('loginEmail').value,
                contrasena: document.getElementById('loginPassword').value
            });
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            window.location.href = '/dashboard.html';
        } catch (error) {
            showToast(error.message, 'error');
            setBtnLoading(btn, false);
        }
    });
}

// --- Dashboard Handling (dashboard.html) ---
if (window.location.pathname.endsWith('dashboard.html')) {
    
    const user = JSON.parse(localStorage.getItem('user'));
    let currentTickets = [];
    let showingCompleted = false;

    // UI Elements
    const domUserName = document.getElementById('userNameDisplay');
    const domUserRole = document.getElementById('userRoleDisplay');
    const domAvatar = document.getElementById('userAvatar');
    const btnNewTicket = document.getElementById('btnNewTicket');
    const btnExport = document.getElementById('btnExport');
    const ticketsList = document.getElementById('ticketsList');
    const pageTitle = document.getElementById('pageTitle');
    const navCompleted = document.getElementById('nav-item-completed');
    const modal = document.getElementById('ticketModal');
    
    // Init User Interface
    domUserName.textContent = `${user.nombre} ${user.apellido}`;
    domUserRole.textContent = user.rol;
    domAvatar.textContent = user.nombre.charAt(0).toUpperCase();

    if (user.rol === 'admin') {
        pageTitle.textContent = "Todos los Tickets";
        navCompleted.style.display = 'block';
        btnExport.style.display = 'flex'; // Visible for admin on main page? No, we'll show it based on view.
        btnExport.style.display = 'none'; // Initially hidden, only shown in Completados
    } else {
        btnNewTicket.style.display = 'flex';
    }

    // Load Tickets
    async function loadTickets() {
        ticketsList.innerHTML = '<div class="loading-spinner">Cargando tickets...</div>';
        try {
            const tickets = await apiCall('/tickets');
            currentTickets = tickets;
            renderTickets();
        } catch (e) {
            if (e.message.includes('Token')) {
                logout();
            } else {
                ticketsList.innerHTML = '<div class="empty-state"><p>Error cargando tickets.</p></div>';
                showToast(e.message, 'error');
            }
        }
    }

    function renderTickets() {
        // Filter based on view (Active vs Completed)
        // Completed = "finalizado". Solucionado is somewhat in-between, standard users finalize when solved. 
        // For admin: he marks Solucionado. 
        // Let's define "Completed" as status === 'finalizado' AND status === 'solucionado' for the sake of filtering view.
        
        let displayTickets = showingCompleted 
            ? currentTickets.filter(t => t.status === 'solucionado' || t.status === 'finalizado')
            : currentTickets.filter(t => t.status !== 'solucionado' && t.status !== 'finalizado');

        if (displayTickets.length === 0) {
            ticketsList.innerHTML = `
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                    <p>No hay tickets para mostrar en esta vista.</p>
                </div>`;
            return;
        }

        ticketsList.innerHTML = displayTickets.map(t => {
            const urgencyClass = `urg-pill-${t.urgency.toLowerCase()}`;
            
            // Actions based on role and status
            let actionsHtml = '';
            if (!showingCompleted) {
                if (user.rol === 'admin') {
                    if (t.status === 'abierto') {
                        actionsHtml += `<button class="btn btn-secondary btn-sm" onclick="updateTicketStatus('${t.id}', 'solucionado')">Marcar Solucionado</button>`;
                    }
                } else {
                    if (t.status === 'abierto') {
                        actionsHtml += `<button class="btn btn-outline" onclick="openEditTicket('${t.id}')">Editar</button>`;
                    }
                    if (t.status === 'abierto' || t.status === 'solucionado') {
                        actionsHtml += `<button class="btn btn-secondary" onclick="updateTicketStatus('${t.id}', 'finalizado')">Ya se solucionó (Finalizar)</button>`;
                    }
                }
            }

            return `
            <div class="ticket-card">
                <div class="ticket-header">
                    <div>
                        <div class="ticket-title">${t.category}</div>
                        <div class="ticket-meta">
                            <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg> ${t.user_name} (${t.user_dept})</span>
                            •
                            <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg> ${formatDate(t.created_at)}</span>
                        </div>
                    </div>
                    <span class="urgency-badge ${urgencyClass}">${t.urgency}</span>
                </div>
                <div class="ticket-desc">${t.description}</div>
                <div class="ticket-footer">
                    <div class="status-indicator status-${t.status.toLowerCase()}">
                        <div class="status-dot"></div>
                        <span class="status-text">${t.status}</span>
                    </div>
                    <div class="ticket-actions">${actionsHtml}</div>
                </div>
            </div>`;
        }).join('');
    }

    // Modal Form actions (Create / Edit)
    btnNewTicket.addEventListener('click', () => {
        document.getElementById('ticketDataForm').reset();
        document.getElementById('ticketIdToEdit').value = '';
        document.getElementById('modalTitle').textContent = 'Nuevo Ticket';
        modal.classList.add('active');
    });

    window.openEditTicket = (id) => {
        const t = currentTickets.find(x => x.id === id);
        if(!t) return;
        document.getElementById('ticketIdToEdit').value = id;
        document.getElementById('ticketCategory').value = t.category;
        document.querySelector(`.urg-radio input[value="${t.urgency}"]`).checked = true;
        document.getElementById('ticketDesc').value = t.description;
        document.getElementById('modalTitle').textContent = 'Editar Ticket';
        modal.classList.add('active');
    };

    document.getElementById('btnCancelModal').addEventListener('click', () => modal.classList.remove('active'));
    document.getElementById('btnCloseModal').addEventListener('click', () => modal.classList.remove('active'));

    document.getElementById('ticketDataForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btnSaveTicket');
        setBtnLoading(btn, true);

        const id = document.getElementById('ticketIdToEdit').value;
        const data = {
            category: document.getElementById('ticketCategory').value,
            urgency: document.querySelector('input[name="urgency"]:checked').value,
            description: document.getElementById('ticketDesc').value
        };

        try {
            if (id) {
                await apiCall(`/tickets/${id}`, 'PUT', data);
                showToast('Ticket actualizado');
            } else {
                await apiCall('/tickets', 'POST', data);
                showToast('Ticket creado exitosamente');
            }
            modal.classList.remove('active');
            loadTickets();
        } catch (error) {
            showToast(error.message, 'error');
        } finally {
            setBtnLoading(btn, false);
        }
    });

    // Helper Dialog
    function askConfirm(title, text, onConfirm) {
        const dialog = document.getElementById('confirmModal');
        document.getElementById('confirmTitle').textContent = title;
        document.getElementById('confirmText').textContent = text;
        
        dialog.classList.add('active');
        
        const btnOk = document.getElementById('btnConfirmOk');
        const btnCancel = document.getElementById('btnConfirmCancel');
        
        // Clear old listeners by cloning
        const newOk = btnOk.cloneNode(true);
        btnOk.parentNode.replaceChild(newOk, btnOk);
        const newCancel = btnCancel.cloneNode(true);
        btnCancel.parentNode.replaceChild(newCancel, btnCancel);

        newOk.addEventListener('click', () => {
            dialog.classList.remove('active');
            onConfirm();
        });
        newCancel.addEventListener('click', () => dialog.classList.remove('active'));
    }

    window.updateTicketStatus = (id, newStatus) => {
        askConfirm('Confirmar Acción', `¿Deseas marcar este ticket como ${newStatus}?`, async () => {
            try {
                await apiCall(`/tickets/${id}`, 'PUT', { status: newStatus });
                showToast(`Ticket marcado como ${newStatus}`);
                loadTickets();
            } catch (error) {
                showToast(error.message, 'error');
            }
        });
    };

    // Navigation
    document.getElementById('nav-tickets').addEventListener('click', (e) => {
        e.preventDefault();
        showingCompleted = false;
        document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));
        e.currentTarget.classList.add('active');
        pageTitle.textContent = user.rol === 'admin' ? 'Todos los Tickets' : 'Mis Tickets';
        if(user.rol === 'admin') btnExport.style.display = 'none';
        renderTickets();
    });

    if(navCompleted) {
        document.getElementById('nav-completed').addEventListener('click', (e) => {
            e.preventDefault();
            showingCompleted = true;
            document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));
            e.currentTarget.classList.add('active');
            pageTitle.textContent = 'Tickets Completados';
            btnExport.style.display = 'flex';
            renderTickets();
        });
    }

    // Export Logic
    const exportModal = document.getElementById('exportModal');
    btnExport.addEventListener('click', () => {
        // Preset inputs
        document.getElementById('exportResults').style.display = 'none';
        const d = new Date();
        document.getElementById('exportMonth').value = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
        exportModal.classList.add('active');
    });
    
    document.getElementById('btnCloseExport').addEventListener('click', () => exportModal.classList.remove('active'));
    document.getElementById('btnCancelExport').addEventListener('click', () => exportModal.classList.remove('active'));

    function generateChartsBase64(data) {
        return new Promise((resolve) => {
            if (!window.Chart) return resolve({});
            
            // Create hidden canvases
            const cCat = document.createElement('canvas');
            cCat.width = 600; cCat.height = 400;
            const cUrg = document.createElement('canvas');
            cUrg.width = 600; cUrg.height = 400;
            
            // Draw Category Chart
            new Chart(cCat, {
                type: 'bar',
                data: {
                    labels: Object.keys(data.categorias),
                    datasets: [{ label: 'Tickets por Categoría', data: Object.values(data.categorias), backgroundColor: '#3b82f6' }]
                },
                options: { animation: false, responsive: false }
            });
            
            // Draw Urgency Chart
            const uData = data.urgencias;
            const uLabels = Object.keys(uData);
            const uColors = uLabels.map(l => {
                if(l.toLowerCase()==='leve') return '#10b981';
                if(l.toLowerCase()==='media') return '#f59e0b';
                return '#ef4444';
            });
            new Chart(cUrg, {
                type: 'bar',
                data: {
                    labels: uLabels,
                    datasets: [{ label: 'Tickets por Urgencia', data: Object.values(uData), backgroundColor: uColors }]
                },
                options: { animation: false, responsive: false }
            });
            
            // We need a slight timeout for Chart.js rendering queue
            setTimeout(() => {
                const catB64 = cCat.toDataURL('image/png').split(',')[1];
                const urgB64 = cUrg.toDataURL('image/png').split(',')[1];
                resolve({ catB64, urgB64 });
            }, 100);
        });
    }

    document.getElementById('btnRunExport').addEventListener('click', async (e) => {
        e.preventDefault(); 
        const monthVal = document.getElementById('exportMonth').value;
        if(!monthVal) return showToast('Selecciona un mes válido', 'error');
        
        const btn = document.getElementById('btnRunExport');
        try {
            setBtnLoading(btn, true);

            const data = await apiCall(`/export?month=${monthVal}`);
            const resDiv = document.getElementById('exportResults');
            resDiv.style.display = 'block';
            document.getElementById('resTotal').textContent = `Total incidencias: ${data.total}`;
            document.getElementById('resUrg').innerHTML = Object.keys(data.urgencias).map(k => `<li>${k}: <b>${data.urgencias[k]}</b></li>`).join('') || '<li>Sin datos</li>';
            document.getElementById('resCat').innerHTML = Object.keys(data.categorias).map(k => `<li>${k}: <b>${data.categorias[k]}</b></li>`).join('') || '<li>Sin datos</li>';

            // Generate Charts
            const { catB64, urgB64 } = await generateChartsBase64(data);

            // Fetch Excel
            const excelRes = await fetch(`${API_URL}/export-excel`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    month: monthVal,
                    chartCategoryBase64: catB64,
                    chartUrgencyBase64: urgB64
                })
            });

            if(!excelRes.ok) throw new Error('Error generando archivo Excel');
            
            const blob = await excelRes.blob();
            if (window.navigator && window.navigator.msSaveOrOpenBlob) {
                window.navigator.msSaveOrOpenBlob(blob, `Reporte_Incidencias_${monthVal}.xlsx`);
            } else {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = `Reporte_Incidencias_${monthVal}.xlsx`;
                document.body.appendChild(a);
                a.click();
                
                setTimeout(() => {
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                }, 100);
            }
            showToast('Informe exportado exitosamente');
        } catch(err) {
            showToast(err.message, 'error');
        } finally {
            setBtnLoading(btn, false);
        }
    });

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', logout);

    function logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/index.html';
    }

    // Initial Load
    loadTickets();
}

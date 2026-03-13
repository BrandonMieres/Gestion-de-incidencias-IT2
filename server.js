require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const exceljs = require('exceljs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();

// --- Security & Middlewares ---
app.use(helmet({
    contentSecurityPolicy: false // Disabled temporarily to allow inline styles/scripts in Vanilla prototype
}));
app.use(express.static('public'));
app.use(express.json({ limit: '10mb' }));
app.use(cors());

// --- Rate Limiting for Auth ---
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 auth requests per windowMs
    message: { error: 'Demasiados intentos de inicio de sesión o registro, por favor intente de nuevo más tarde.' }
});

const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.SECRET_KEY || 'default_secret_key_fallback';

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');

// --- Initialization ---
function initData() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

    if (!fs.existsSync(USERS_FILE)) {
        const defaultAdminUser = process.env.ADMIN_USERNAME || 'admin';
        const defaultAdminPass = process.env.ADMIN_PASSWORD || 'admin123';
        const adminHash = bcrypt.hashSync(defaultAdminPass, 10);
        const initialUsers = [{
            id: '1',
            nombre: 'Admin',
            apellido: 'Sistema',
            departamento: 'IT',
            email: defaultAdminUser,
            contrasena: adminHash,
            rol: 'admin'
        }];
        fs.writeFileSync(USERS_FILE, JSON.stringify(initialUsers, null, 2));
    }

    if (!fs.existsSync(TICKETS_FILE)) {
        fs.writeFileSync(TICKETS_FILE, JSON.stringify([], null, 2));
    }
}
initData();

// --- JSON Utils ---
function readJson(filePath) {
    try { return JSON.parse(fs.readFileSync(filePath, 'utf-8')); } 
    catch(e) { return []; }
}
function writeJson(filePath, data) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// --- Middlewares ---
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.status(403).json({ error: 'Token inválido o expirado.' });
        req.user = user;
        next();
    });
}

function requireAdmin(req, res, next) {
    if (req.user.rol !== 'admin') {
        return res.status(403).json({ error: 'Require privilegios de administrador.' });
    }
    next();
}

// =================================
// 1. AUTHENTICATION ENDPOINTS
// =================================

// Register standard user
app.post('/api/auth/register', authLimiter, (req, res, next) => {
    try {
        const { nombre, apellido, departamento, email, contrasena } = req.body;
    
    // Validation
    if (!nombre || !apellido || !departamento || !email || !contrasena) {
        return res.status(400).json({ error: 'Todos los campos son obligatorios.' });
    }

    const users = readJson(USERS_FILE);
    
    // Check if exists
    if (users.find(u => u.email === email)) {
        return res.status(400).json({ error: 'El email o usuario ya está registrado.' });
    }

    const newUser = {
        id: Date.now().toString(),
        nombre,
        apellido,
        departamento,
        email,
        contrasena: bcrypt.hashSync(contrasena, 10),
        rol: 'usuario'
    };

        users.push(newUser);
        writeJson(USERS_FILE, users);
        res.status(201).json({ message: 'Usuario registrado exitosamente.' });
    } catch(err) { next(err); }
});

// Login user
app.post('/api/auth/login', authLimiter, (req, res, next) => {
    try {
        const { email, contrasena } = req.body;
    const users = readJson(USERS_FILE);
    const user = users.find(u => u.email === email);

    if (!user || !bcrypt.compareSync(contrasena, user.contrasena)) {
        return res.status(401).json({ error: 'Credenciales inválidas.' });
    }

        const token = jwt.sign(
            { id: user.id, rol: user.rol, email: user.email, nombre: user.nombre }, 
            SECRET_KEY, 
            { expiresIn: '8h' }
        );
        
        res.json({ token, user: { id: user.id, nombre: user.nombre, apellido: user.apellido, rol: user.rol } });
    } catch(err) { next(err); }
});


// =================================
// 2. TICKETS ENDPOINTS
// =================================

// Create
app.post('/api/tickets', authenticateToken, (req, res) => {
    const { category, urgency, description } = req.body;
    
    if (!category || !urgency || !description) {
         return res.status(400).json({ error: 'Faltan campos obligatorios.' });
    }

    const tickets = readJson(TICKETS_FILE);
    const newTicket = {
        id: Date.now().toString(),
        user_id: req.user.id,
        category,
        urgency,
        description,
        status: 'abierto', // abierto, solucionado, finalizado
        created_at: new Date().toISOString(),
        closed_at: null
    };

    tickets.push(newTicket);
    writeJson(TICKETS_FILE, tickets);
    res.status(201).json(newTicket);
});

// List
app.get('/api/tickets', authenticateToken, (req, res) => {
    let tickets = readJson(TICKETS_FILE);
    const users = readJson(USERS_FILE);

    // Attach user information quickly
    tickets = tickets.map(t => {
        const u = users.find(usr => usr.id === t.user_id);
        return { 
            ...t, 
            user_name: u ? `${u.nombre} ${u.apellido}` : 'Desconocido',
            user_dept: u ? u.departamento : 'N/A'
        };
    });

    if (req.user.rol !== 'admin') {
        // Normal user only sees their own
        tickets = tickets.filter(t => t.user_id === req.user.id);
        // Sort newest first
        tickets.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
    } else {
        // Admin sees all, sorted by Category (asc) then Urgency (desc: Urgente > Media > Leve)
        const urgencyWeight = { 'Urgente': 3, 'Media': 2, 'Leve': 1 };
        
        tickets.sort((a, b) => {
            if (a.category < b.category) return -1;
            if (a.category > b.category) return 1;
            
            const wA = urgencyWeight[a.urgency] || 0;
            const wB = urgencyWeight[b.urgency] || 0;
            return wB - wA;
        });
    }

    res.json(tickets);
});

// Update
app.put('/api/tickets/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    const updates = req.body;
    const tickets = readJson(TICKETS_FILE);
    const index = tickets.findIndex(t => t.id === id);

    if (index === -1) return res.status(404).json({ error: 'Ticket no encontrado.' });
    
    const ticket = tickets[index];

    // Authorization
    if (req.user.rol !== 'admin' && ticket.user_id !== req.user.id) {
        return res.status(403).json({ error: 'No tienes permiso para modificar este ticket.' });
    }

    // Role-based restrictions
    if (updates.status) {
        if (req.user.rol !== 'admin' && updates.status === 'solucionado') {
            return res.status(403).json({ error: 'Solo el administrador puede marcar como solucionado.' });
        }
        if (updates.status === 'finalizado' && ticket.status !== 'abierto' && ticket.status !== 'solucionado') {
           // Basic logic: users can mark finalizado 
        }
        
        // Handle closed_at date logic
        if (['solucionado', 'finalizado'].includes(updates.status) && ticket.status === 'abierto') {
            updates.closed_at = new Date().toISOString();
        } else if (updates.status === 'abierto') {
            updates.closed_at = null;
        }
    }

    // Merge changes
    // User can only update category/urgency/description if it belongs to them and is not closed optionally, but for simplicity
    
    // Whitelist what can be updated via spread to prevent user_id overrides
    const allowedUpdates = {};
    if (updates.category) allowedUpdates.category = updates.category;
    if (updates.urgency) allowedUpdates.urgency = updates.urgency;
    if (updates.description) allowedUpdates.description = updates.description;
    if (updates.status) allowedUpdates.status = updates.status;
    if (updates.closed_at !== undefined) allowedUpdates.closed_at = updates.closed_at;

    tickets[index] = { ...ticket, ...allowedUpdates };
    
    writeJson(TICKETS_FILE, tickets);
    res.json(tickets[index]);
});

// =================================
// 3. ADMIN EXPORT (Stats)
// =================================
app.get('/api/export', authenticateToken, requireAdmin, (req, res) => {
    const { month } = req.query; 
    if (!month) return res.status(400).json({ error: 'El parámetro month (YYYY-MM) es requerido.' });

    const [yearStr, monthStr] = month.split('-');
    const iYear = parseInt(yearStr);
    const iMonth = parseInt(monthStr);

    const tickets = readJson(TICKETS_FILE);
    const users = readJson(USERS_FILE);
    
    let total = 0;
    let totalSolved = 0;
    let totalPending = 0;
    const categorias = {};
    const urgencias = {};
    const userStats = {}; // { userId: count }

    tickets.forEach(t => {
        const d = new Date(t.created_at);
        if (d.getFullYear() === iYear && d.getMonth() + 1 === iMonth) {
            total++;
            categorias[t.category] = (categorias[t.category] || 0) + 1;
            urgencias[t.urgency] = (urgencias[t.urgency] || 0) + 1;
            userStats[t.user_id] = (userStats[t.user_id] || 0) + 1;
            
            if (t.status === 'solucionado' || t.status === 'finalizado') {
                totalSolved++;
            } else {
                totalPending++;
            }
        }
    });

    const usuariosList = Object.keys(userStats).map(uid => {
        const u = users.find(x => x.id === uid);
        return {
            nombre: u ? u.nombre : 'Desconocido',
            apellido: u ? u.apellido : '',
            departamento: u ? u.departamento : 'N/A',
            tickets_creados: userStats[uid]
        };
    });

    res.json({ total, totalSolved, totalPending, categorias, urgencias, usuariosList });
});

app.post('/api/export-excel', authenticateToken, requireAdmin, async (req, res, next) => {
    try {
        const { month, chartCategoryBase64, chartUrgencyBase64 } = req.body;
        if (!month) return res.status(400).json({ error: 'Falta mes.' });
        
        // Fetch stats again
        const [yearStr, monthStr] = month.split('-');
        const iYear = parseInt(yearStr);
        const iMonth = parseInt(monthStr);
        const tickets = readJson(TICKETS_FILE);
        const users = readJson(USERS_FILE);
        
        let total = 0, totalSolved = 0, totalPending = 0;
        const userStats = {};
        
        tickets.forEach(t => {
            const d = new Date(t.created_at);
            if (d.getFullYear() === iYear && d.getMonth() + 1 === iMonth) {
                total++;
                userStats[t.user_id] = (userStats[t.user_id] || 0) + 1;
                if (t.status === 'solucionado' || t.status === 'finalizado') totalSolved++;
                else totalPending++;
            }
        });
        
        const usuariosList = Object.keys(userStats).map(uid => {
            const u = users.find(x => x.id === uid);
            return {
                nombre: u ? u.nombre : 'Desconocido',
                apellido: u ? u.apellido : '',
                departamento: u ? u.departamento : 'N/A',
                tickets_creados: userStats[uid]
            };
        });

        const workbook = new exceljs.Workbook();
        
        // --- HOJA 1: RESUMEN Y GRÁFICOS ---
        const wsData = workbook.addWorksheet('Resumen de Incidencias');
        wsData.columns = [ { header: 'Métrica', key: 'metric', width: 25 }, { header: 'Valor', key: 'value', width: 15 } ];
        
        wsData.addRow({ metric: 'Mes de Exportación', value: month });
        wsData.addRow({ metric: 'Total Tickets Creados', value: total });
        wsData.addRow({ metric: 'Tickets Solucionados', value: totalSolved });
        wsData.addRow({ metric: 'Tickets Pendientes', value: totalPending });
        
        wsData.getRow(1).font = { bold: true };
        
        // Add Images
        if (chartCategoryBase64) {
            const imageId1 = workbook.addImage({ base64: chartCategoryBase64, extension: 'png' });
            wsData.addImage(imageId1, 'D2:J15'); // Place chart in D2 to J15
        }
        if (chartUrgencyBase64) {
            const imageId2 = workbook.addImage({ base64: chartUrgencyBase64, extension: 'png' });
            wsData.addImage(imageId2, 'D17:J30'); // Place chart below
        }

        // --- HOJA 2: USUARIOS ---
        const wsUsers = workbook.addWorksheet('Usuarios con Tickets');
        wsUsers.columns = [
            { header: 'Nombre', key: 'nombre', width: 20 },
            { header: 'Apellido', key: 'apellido', width: 20 },
            { header: 'Departamento', key: 'departamento', width: 20 },
            { header: 'Tickets Creados', key: 'tickets_creados', width: 15 }
        ];
        wsUsers.getRow(1).font = { bold: true };
        
        usuariosList.forEach(u => wsUsers.addRow(u));

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=Reporte_Incidencias_${month}.xlsx`);
        
        await workbook.xlsx.write(res);
        res.end();
    } catch(err) {
        next(err);
    }
});

// =================================
// GLOBAL ERROR HANDLER
// =================================
app.use((err, req, res, next) => {
    console.error('SERVER ERROR:', err);
    res.status(500).json({ error: 'Fallo interno del servidor. Contacta al administrador.' });
});

app.listen(PORT, () => {
    console.log(`🚀 API Server running on http://localhost:${PORT}`);
});

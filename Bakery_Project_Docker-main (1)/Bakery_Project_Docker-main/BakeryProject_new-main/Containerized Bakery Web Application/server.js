const http = require('http');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

// Database Connection
let pool = null;
const initDB = async () => {
    try {
        const host = process.env.DB_HOST || '127.0.0.1';
        const user = process.env.DB_USER || 'root';
        const password = process.env.DB_PASS || 'root';
        const database = process.env.DB_NAME || 'bakery_db';
        pool = mysql.createPool({ host, user, password, database, waitForConnections: true, connectionLimit: 10, queueLimit: 0 });
        
        // Ensure admin user exists
        const adminUser = 'admin';
        const adminPass = 'admin123';
        const [adminRows] = await pool.query('SELECT id FROM users WHERE role = ?', ['admin']);
        if (adminRows.length === 0) {
            const hash = await bcrypt.hash(adminPass, 10);
            await pool.query('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)', [adminUser, 'admin@bakery.com', hash, 'admin']);
        }
        console.log('Connected to Database and Admin checked');
    } catch (e) {
        console.error('DB Initialization Error:', e.message);
    }
};

initDB();

// Helper to send JSON responses
const sendJson = (res, statusCode, data) => {
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
};

// Route Handlers
const routes = {
    'POST:/api/register': async (req, res, body) => {
        const { username, email, password } = JSON.parse(body);
        if (!username || !email || !password) return sendJson(res, 400, { status: 'error', message: 'Missing fields' });
        const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
        if (exists.length > 0) return sendJson(res, 409, { status: 'error', message: 'Email already registered' });
        
        const hash = await bcrypt.hash(password, 10);
        await pool.query('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)', [username, email, hash]);
        sendJson(res, 201, { status: 'ok', message: 'Registered successfully' });
    },
    'POST:/api/login': async (req, res, body) => {
        const { email, password } = JSON.parse(body);
        if (!email || !password) return sendJson(res, 400, { status: 'error', message: 'Missing fields' });
        const [rows] = await pool.query('SELECT id, username, password_hash, role FROM users WHERE email = ?', [email]);
        if (rows.length === 0) return sendJson(res, 404, { status: 'error', message: 'User not found' });
        
        const ok = await bcrypt.compare(password, rows[0].password_hash);
        if (!ok) return sendJson(res, 401, { status: 'error', message: 'Invalid password' });
        sendJson(res, 200, { status: 'ok', user: { id: rows[0].id, username: rows[0].username, role: rows[0].role } });
    },
    'POST:/api/employee/login': async (req, res, body) => {
        const { email, password } = JSON.parse(body);
        if (!email || !password) return sendJson(res, 400, { status: 'error', message: 'Missing fields' });
        const [rows] = await pool.query('SELECT id, username, password_hash, role FROM users WHERE email = ?', [email]);
        if (rows.length === 0) return sendJson(res, 404, { status: 'error', message: 'Employee not found' });
        
        const ok = await bcrypt.compare(password, rows[0].password_hash);
        if (!ok) return sendJson(res, 401, { status: 'error', message: 'Invalid password' });
        sendJson(res, 200, { status: 'ok', user: { id: rows[0].id, username: rows[0].username, role: rows[0].role } });
    },
    'POST:/api/admin/login': async (req, res, body) => {
        const { username, password } = JSON.parse(body);
        if (!username || !password) return sendJson(res, 400, { status: 'error', message: 'Missing fields' });
        const [rows] = await pool.query('SELECT id, username, password_hash, role FROM users WHERE username = ? AND role = "admin"', [username]);
        if (rows.length === 0) return sendJson(res, 404, { status: 'error', message: 'Admin not found' });
        
        const ok = await bcrypt.compare(password, rows[0].password_hash);
        if (!ok) return sendJson(res, 401, { status: 'error', message: 'Invalid password' });
        sendJson(res, 200, { status: 'ok', message: 'Login successful' });
    },
    'GET:/api/products': async (req, res) => {
        const [rows] = await pool.query('SELECT * FROM products ORDER BY id ASC');
        sendJson(res, 200, rows);
    },
    'GET:/api/admin/products': async (req, res) => {
        const [rows] = await pool.query('SELECT * FROM products ORDER BY id ASC');
        sendJson(res, 200, rows);
    },
    'POST:/api/admin/products': async (req, res, body) => {
        const { name, price, image, quantity } = JSON.parse(body);
        await pool.query('INSERT INTO products (name, price, image, quantity) VALUES (?, ?, ?, ?)', [name, price, image, quantity]);
        sendJson(res, 201, { status: 'ok', message: 'Product added' });
    },
    'PUT:/api/admin/products': async (req, res, body) => {
        const { id, name, price, image, quantity } = JSON.parse(body);
        await pool.query('UPDATE products SET name=?, price=?, image=?, quantity=? WHERE id=?', [name, price, image, quantity, id]);
        sendJson(res, 200, { status: 'ok', message: 'Product updated' });
    },
    'DELETE:/api/admin/products': async (req, res, body) => {
        const { id } = JSON.parse(body);
        await pool.query('DELETE FROM products WHERE id=?', [id]);
        sendJson(res, 200, { status: 'ok', message: 'Product deleted' });
    },
    'POST:/api/orders': async (req, res, body) => {
        const { user_id, customer_name, customer_email, customer_address, items, total_cost } = JSON.parse(body);
        const [res_order] = await pool.query(
            'INSERT INTO orders (user_id, customer_name, customer_email, customer_address, items, total_cost) VALUES (?, ?, ?, ?, ?, ?)',
            [user_id || null, customer_name, customer_email, customer_address, JSON.stringify(items), total_cost]
        );
        sendJson(res, 201, { status: 'ok', orderId: res_order.insertId });
    },
    'GET:/api/admin/orders': async (req, res) => {
        const [rows] = await pool.query('SELECT * FROM orders ORDER BY created_at DESC');
        sendJson(res, 200, rows);
    },
    'PUT:/api/admin/orders': async (req, res, body) => {
        const { id, status, message } = JSON.parse(body);
        await pool.query('UPDATE orders SET status=?, admin_message=? WHERE id=?', [status, message, id]);
        sendJson(res, 200, { status: 'ok', message: 'Order updated' });
    },
    'POST:/api/contact': async (req, res, body) => {
        const { name, email, subject, message } = JSON.parse(body);
        if (!name || !email || !message) return sendJson(res, 400, { status: 'error', message: 'Missing fields' });
        await pool.query('INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)', [name, email, subject, message]);
        sendJson(res, 201, { status: 'ok', message: 'Message sent' });
    }
};

const server = http.createServer((req, res) => {
    // CORS configuration
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', async () => {
        const url = req.url.split('?')[0]; // Remove query params if any
        const method = req.method;
        const routeKey = `${method}:${url}`;

        try {
            if (!pool) throw new Error('Database not connected');

            // Dynamic routing
            if (routes[routeKey]) {
                await routes[routeKey](req, res, body);
            } 
            // Dynamic path for user orders (e.g., /api/user/orders/123)
            else if (url.startsWith('/api/user/orders/') && method === 'GET') {
                const userId = url.split('/').pop();
                const [rows] = await pool.query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [userId]);
                sendJson(res, 200, rows);
            } 
            // Not Found
            else {
                sendJson(res, 404, { error: 'Not Found' });
            }
        } catch (e) {
            console.error(`[${method}] ${url} Error:`, e.message);
            sendJson(res, 500, { error: 'Internal Server Error' });
        }
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));

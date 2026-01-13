const express = require('express');
const mysql = require('mysql2');
const bodyParser = require('body-parser');

const app = express();
app.use(bodyParser.json());

// MySQL connection
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',      
    password: 'root',      
    database: 'office_db',
    port: 3307,
    multipleStatements: true
});

db.connect(err => {
    if (err) throw err;
    console.log('Connected to MySQL database.');
});

/////////////////////////////////
// GET all employees
/////////////////////////////////
app.get('/employees', (req, res) => {
    db.query('CALL get_all_employees()', (err, results) => {
        if (err) return res.status(500).json({ error: err.sqlMessage });
        res.json(results[0]); // procedures return results as first element
    });
});

/////////////////////////////////
// GET employee by ID
/////////////////////////////////
app.get('/employee/:id', (req, res) => {
    const empId = req.params.id;
    db.query('CALL get_employee_by_id(?)', [empId], (err, results) => {
        if (err) return res.status(500).json({ error: err.sqlMessage });
        if (results[0].length === 0) return res.status(404).json({ message: 'Employee not found' });
        res.json(results[0][0]);
    });
});

/////////////////////////////////
// POST add employee via procedure
/////////////////////////////////
app.post('/employee', (req, res) => {
    const { emp_name, emp_email, dept_id, salary, city = 'Colombo' } = req.body;

    db.query(
        'CALL add_employee_with_audit(?,?,?,?,?)',
        [emp_name, emp_email, dept_id, salary, city],
        (err, results) => {
            if (err) return res.status(500).json({ error: err.sqlMessage });
            // Fetch the newly added employee using LAST_INSERT_ID
            db.query('SELECT * FROM employees WHERE emp_id = LAST_INSERT_ID()', (err2, emp) => {
                if (err2) return res.status(500).json({ error: err2.sqlMessage });
                res.json({ message: 'Employee added successfully', employee: emp[0] });
            });
        }
    );
});

/////////////////////////////////
// PUT update employee (triggers handle audit)
/////////////////////////////////
app.put('/employee/:id', (req, res) => {
    const empId = req.params.id;
    const { emp_name, emp_email, dept_id, salary, city } = req.body;

    const sql = `
        UPDATE employees
        SET emp_name = ?, emp_email = ?, dept_id = ?, salary = ?
        WHERE emp_id = ?
    `;

    db.query(sql, [emp_name, emp_email, dept_id, salary, empId], (err, results) => {
        if (err) return res.status(500).json({ error: err.sqlMessage });
        if (results.affectedRows === 0) return res.status(404).json({ message: 'Employee not found' });
        res.json({ message: 'Employee updated successfully' });
    });
});

/////////////////////////////////
// DELETE employee (triggers handle audit)
/////////////////////////////////
app.delete('/employee/:id', (req, res) => {
    const empId = req.params.id;

    db.query('DELETE FROM employees WHERE emp_id = ?', [empId], (err, results) => {
        if (err) return res.status(500).json({ error: err.sqlMessage });
        if (results.affectedRows === 0) return res.status(404).json({ message: 'Employee not found' });
        res.json({ message: 'Employee deleted successfully' });
    });
});

/////////////////////////////////
// Count employees by department (OUT parameter)
/////////////////////////////////
app.get('/employees/count/:dept_id', (req, res) => {
    const deptId = req.params.dept_id;

    // now multiple statements are allowed
    const sql = 'CALL count_employees_by_department(?, @emp_count); SELECT @emp_count as count;';

    db.query(sql, [deptId], (err, results) => {
        if (err) return res.status(500).json({ error: err.sqlMessage });

        // results[1] contains the SELECT @emp_count result
        res.json({
            department_id: deptId,
            employee_count: results[1][0].count
        });
    });
});

app.listen(3000, () => {
    console.log('Server running on port 3000');
});
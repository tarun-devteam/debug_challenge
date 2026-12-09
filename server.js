const express = require('express');
const authRoutes = require('./auth');
const todoRoutes = require('./todos');

const app = express();
const PORT = process.env.PORT || 3000;

// Test-harness marker: `npm run check` sends this header so you can see which
// check is hitting the server in this terminal. Leave it as is.
app.use((req, res, next) => {
  if (req.headers['x-check-name']) console.log(`\n--- check: ${req.headers['x-check-name']} ---`);
  next();
});

app.use(express.json());
app.use('/auth', authRoutes);
app.use('/todos', todoRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'route not found' });
});

app.use((err, req, res, next) => {
  res.status(err.status || 500).json({ error: err.message });
});

app.listen(PORT, () => {
  console.log(`Todo API listening on http://localhost:${PORT}`);
});

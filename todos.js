const express = require('express');
const { requireAuth } = require('./auth');
const { validateTodo } = require('./validate');

const router = express.Router();
router.use(requireAuth);

// In-memory store (resets every time the server restarts)
let nextId = 4;
const todos = [
  { id: 1, userId: 1, title: 'Buy milk', completed: false },
  { id: 2, userId: 1, title: 'Write report', completed: true },
  { id: 3, userId: 2, title: 'Book flights', completed: false },
];

function findTodo(id) {
  return todos.find((t) => t.id === id);
}

// GET /todos -> only the logged in user's todos
router.get('/', (req, res) => {
  res.json(todos.filter((t) => t.userId === req.user.id));
});

// POST /todos { title, completed? }
router.post('/', (req, res) => {
  const { error, value } = validateTodo(req.body);
  if (error) return res.status(400).json({ error });

  const todo = {
    id: nextId++,
    userId: req.user.id,
    title: value.title,
    completed: value.completed ?? false,
  };
  todos.push(todo);
  res.status(201).json(todo);
});

// GET /todos/:id  (404 if missing, 403 if it belongs to someone else)
router.get('/:id', (req, res) => {
  const todo = findTodo(req.params.id);
  if (!todo) return res.status(404).json({ error: 'todo not found' });
  if (todo.userId !== req.user.id) return res.status(403).json({ error: 'forbidden' });
  res.json(todo);
});

// PUT /todos/:id { title?, completed? }
router.put('/:id', (req, res) => {
  const todo = findTodo(req.params.id);
  if (!todo) return res.status(404).json({ error: 'todo not found' });

  const { error, value } = validateTodo(req.body, { partial: true });
  if (error) return res.status(400).json({ error });

  Object.assign(todo, value);
  res.json(todo);
});

// DELETE /todos/:id
router.delete('/:id', (req, res) => {
  const todo = findTodo(req.params.id);
  if (!todo) return res.status(404).json({ error: 'todo not found' });
  if (todo.userId !== req.user.id) return res.status(403).json({ error: 'forbidden' });

  todos.splice(todos.indexOf(todo), 1);
  res.status(204).end();
});

module.exports = router;

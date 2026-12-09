// Validates the body of POST /todos and PUT /todos/:id
//  - title:     non-empty string (after trimming), max 100 chars
//  - completed: boolean
// With { partial: true } (used by PUT) every field is optional.
// Returns { error } or { value } (value contains the cleaned fields).
function validateTodo(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'body must be a JSON object' };
  }

  const value = {};

  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string' || body.title.trim().length === 0) {
      return { error: 'title must be a non-empty string' };
    }
    if (body.title.length > 100) {
      return { error: 'title must be at most 100 characters' };
    }
    value.title = body.title.trim();
  }

  if (body.completed !== undefined) {
    if (typeof body.completed !== 'boolean') {
      return { error: 'completed must be a boolean' };
    }
    value.completed = body.completed;
  }

  return { value };
}

module.exports = { validateTodo };

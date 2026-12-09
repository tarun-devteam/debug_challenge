// In-memory "database" of users.
// Passwords are bcrypt hashes. (Dev credentials: see README.)
const users = [
  {
    id: 1,
    username: 'alice',
    passwordHash: '$2b$08$XWhP7ETZAM4zu20VOOQbguKOsDBoftaQLMahiblDhSEkMo5fo/oFy',
  },
  {
    id: 2,
    username: 'bob',
    passwordHash: '$2b$08$fkWRSPR8BjCdLAeeYVF5JeFubIUa27DG8Na/SlKlts7qsjqrqUSMK',
  },
  {
    id: 3,
    username: 'carol',
    passwordHash: '$2b$08$qSeF2t.DBIbg.RhdUqj4begWCcHJJ/BAXdrRR6eFc.Vxchjn7ATr2',
  },
];

function findByUsername(username) {
  return users.find((u) => u.username === username);
}

function findById(id) {
  return users.find((u) => u.id === id);
}

module.exports = { users, findByUsername, findById };

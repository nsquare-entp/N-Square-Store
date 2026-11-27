/**
 * Test Data Manager
 * Use this script ONLY for local test suites to seed mock accounts and revert them when done.
 * 
 * Usage:
 *   node tests/test_data_manager.js seed    -> Injects mock users & orders for test run
 *   node tests/test_data_manager.js revert  -> Removes mock data, keeping only genuine records
 */

const fs = require('fs');
const path = require('path');

const usersFile = path.join(__dirname, '..', 'data', 'users.json');
const publicUsersFile = path.join(__dirname, '..', 'public', 'data', 'users.json');
const ordersFile = path.join(__dirname, '..', 'data', 'orders.json');
const publicOrdersFile = path.join(__dirname, '..', 'public', 'data', 'orders.json');
const fixtureFile = path.join(__dirname, 'fixtures', 'mock_test_fixtures.json');

const action = process.argv[2];

if (!action || !['seed', 'revert'].includes(action)) {
  console.log('Usage: node tests/test_data_manager.js <seed|revert>');
  process.exit(1);
}

if (!fs.existsSync(fixtureFile)) {
  console.error('Fixture file not found at:', fixtureFile);
  process.exit(1);
}

const fixtures = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));

if (action === 'seed') {
  console.log('--> Seeding mock test fixtures...');
  const currentUsers = fs.existsSync(usersFile) ? JSON.parse(fs.readFileSync(usersFile, 'utf8')) : [];
  const currentOrders = fs.existsSync(ordersFile) ? JSON.parse(fs.readFileSync(ordersFile, 'utf8')) : [];

  const userIds = new Set(currentUsers.map(u => u.id));
  const newUsers = [...currentUsers];
  for (const mu of fixtures.mockUsers) {
    if (!userIds.has(mu.id)) {
      newUsers.push(mu);
    }
  }

  const orderIds = new Set(currentOrders.map(o => o.id));
  const newOrders = [...currentOrders];
  for (const mo of fixtures.mockOrders) {
    if (!orderIds.has(mo.id)) {
      newOrders.push(mo);
    }
  }

  fs.writeFileSync(usersFile, JSON.stringify(newUsers, null, 2), 'utf8');
  fs.writeFileSync(publicUsersFile, JSON.stringify(newUsers, null, 2), 'utf8');
  fs.writeFileSync(ordersFile, JSON.stringify(newOrders, null, 2), 'utf8');
  fs.writeFileSync(publicOrdersFile, JSON.stringify(newOrders, null, 2), 'utf8');

  console.log(`Successfully seeded test data! Users: ${newUsers.length}, Orders: ${newOrders.length}`);
} else if (action === 'revert') {
  console.log('--> Reverting mock test fixtures...');
  const mockUserIds = new Set(fixtures.mockUsers.map(u => u.id));
  const mockOrderIds = new Set(fixtures.mockOrders.map(o => o.id));

  const currentUsers = fs.existsSync(usersFile) ? JSON.parse(fs.readFileSync(usersFile, 'utf8')) : [];
  const currentOrders = fs.existsSync(ordersFile) ? JSON.parse(fs.readFileSync(ordersFile, 'utf8')) : [];

  const cleanUsers = currentUsers.filter(u => !mockUserIds.has(u.id));
  const cleanOrders = currentOrders.filter(o => !mockOrderIds.has(o.id));

  fs.writeFileSync(usersFile, JSON.stringify(cleanUsers, null, 2), 'utf8');
  fs.writeFileSync(publicUsersFile, JSON.stringify(cleanUsers, null, 2), 'utf8');
  fs.writeFileSync(ordersFile, JSON.stringify(cleanOrders, null, 2), 'utf8');
  fs.writeFileSync(publicOrdersFile, JSON.stringify(cleanOrders, null, 2), 'utf8');

  console.log(`Successfully reverted test data! Users: ${cleanUsers.length}, Orders: ${cleanOrders.length}`);
}

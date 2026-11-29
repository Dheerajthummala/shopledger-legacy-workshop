// Inventory tests use Node's built-in runner (`node --test`).
var assert = require('node:assert/strict');
var test = require('node:test');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

test('sellable stock subtracts reservations and is floored at zero', function () {
  assert.equal(inventory.getSellableStock({ stock: 4, reserved: 3 }), 1);
  assert.equal(inventory.getSellableStock({ stock: 1, reserved: 2 }), 0);
  assert.equal(inventory.getSellableStock({ stock: 1 }), 1);
});

test('checkout accepts quantities equal to sellable stock', function () {
  var products = [
    { id: 1, sku: 'DRY-001', name: 'A2 Gir Cow Ghee 500ml', stock: 1 },
    { id: 2, sku: 'SPC-001', name: 'Byadgi Chilli Powder', stock: 4, reserved: 3 },
    { id: 3, sku: 'DRY-TEST', name: 'Rice', stock: 5, reserved: 2 }
  ];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check(products, [{ id: 2, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check(products, [{ id: 3, qty: 3 }]), { ok: true });
});

test('checkout checks total requested stock across lines for the same product', function () {
  var products = [{ id: 1, name: 'Rice', stock: 4, reserved: 3 }];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }, { id: '1', qty: 1 }]), {
    ok: false, msg: 'Rice is out of stock (1 sellable available)'
  });
});

test('checkout accepts quantities below sellable stock and deducts physical units', function () {
  var product = { id: 1, stock: 5, reserved: 2 };
  var items = [{ id: 1, qty: 2 }];

  assert.deepEqual(inventory.check([product], items), { ok: true });
  inventory.reserve([product], items);

  assert.equal(product.stock, 3);
  assert.equal(product.reserved, 2);
  assert.equal(inventory.getSellableStock(product), 1);
});

test('cancelling a pending checkout order restores physical stock once', function () {
  var product = { id: 1, stock: 5, reserved: 2 };
  var db = { products: [product], orders: [], nextOrderId: 1007 };
  var items = [{ id: 1, qty: 2 }];

  inventory.reserve(db.products, items);
  var order = orders.add(db, { status: 'pending', items: items });
  assert.equal(product.stock, 3);

  assert.deepEqual(orders.cancel(db, '1007', 'Customer request'), { ok: true, order: order });
  assert.equal(order.status, 'cancelled');
  assert.equal(order.cancelReason, 'Customer request');
  assert.match(order.cancelledAt, /^\d{2}\/\d{2}\/\d{4}$/);
  assert.equal(product.stock, 5);
  assert.equal(product.reserved, 2);
  assert.equal(inventory.getSellableStock(product), 3);

  assert.deepEqual(orders.cancel(db, '1007'), {
    ok: false, error: 'Order #1007 is already cancelled'
  });
  assert.equal(product.stock, 5);
});

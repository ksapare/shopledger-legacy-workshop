var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice figures match the order pricing total and GST breakdown', function () {
  var items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 2 }];
  var billed = pricing.computeTotals(items, 'WELCOME');
  var order = {
    id: 21,
    items: items,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(figures.subtotal, billed.subtotal);
  assert.equal(figures.discount, billed.discount);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.cgst, billed.cgst);
  assert.equal(figures.sgst, billed.sgst);
  assert.equal(figures.total, billed.total);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 9.5);
  assert.match(html, /CGST/);
  assert.match(html, /SGST/);
  assert.match(html, /\u20b94\.75/);
});

test('CURRENT BEHAVIOUR - order pricing applies the HSN slab to discounted taxable value', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 2 }];

  var totals = pricing.computeTotals(items, 'WELCOME');

  assert.deepEqual(totals, {
    subtotal: 200,
    discount: 10,
    taxable: 190,
    tax: 9.5,
    cgst: 4.75,
    sgst: 4.75,
    total: 199.5,
    lines: [{
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 200,
      discount: 10,
      taxable: 190,
      tax: 9.5,
      net: 199.5
    }]
  });
});

test('invoice uses the HSN rate and matches the billed order total', function () {
  var order = {
    id: 17,
    items: [{ name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 2 }],
    subtotal: 200,
    discount: 0,
    tax: 10,
    total: 210
  };

  var figures = invoice.computeInvoiceFigures(order);
  var html = invoice.render(order);

  assert.equal(figures.subtotal, 200);
  assert.equal(figures.tax, 10);
  assert.equal(figures.cgst, 5);
  assert.equal(figures.sgst, 5);
  assert.equal(figures.total, 210);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 10);
  assert.equal(order.total, 210);
  assert.doesNotMatch(html, /Invoice computed total/);
});

test('invoice percentage coupon matches the order pricing discount and total', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 2 }];
  var priced = pricing.computeTotals(items, 'WELCOME');
  var order = {
    id: 18,
    items: items,
    coupon: 'WELCOME',
    subtotal: priced.subtotal,
    discount: priced.discount,
    tax: priced.tax,
    total: priced.total
  };
  var figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.subtotal, priced.subtotal);
  assert.equal(figures.tax, priced.tax);
  assert.equal(figures.discount, priced.discount);
  assert.equal(figures.total, priced.total);
});

test('GST reconciliation reports pricing-matched order figures as matched', function () {
  var db = {
    orders: [{
      id: 19,
      date: '2026-11-29',
      customer: 'Walk-in',
      items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 2 }],
      subtotal: 200,
      discount: 0,
      tax: 10,
      total: 210
    }],
    products: [],
    customers: []
  };

  var result = reports.getGstReconciliation(db);

  assert.equal(result.totalChecked, 1);
  assert.equal(result.mismatchCount, 0);
  assert.equal(result.totalDelta, 0);
  assert.deepEqual(result.rows[0], {
    orderId: 19,
    date: '2026-11-29',
    customer: 'Walk-in',
    coupon: '',
    ledgerSubtotal: 200,
    ledgerDiscount: 0,
    ledgerTax: 10,
    ledgerTotal: 210,
    invoiceDiscount: 0,
    invoiceTax: 10,
    invoiceTotal: 210,
    delta: 0,
    matched: true
  });
});

test('invoice HTML shows separate CGST and SGST amounts', function () {
  var html = invoice.render({
    id: 20,
    items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 2 }],
    total: 210
  });

  assert.match(html, /<td>CGST<\/td><td class="r">\u20b95\.00<\/td>/);
  assert.match(html, /<td>SGST<\/td><td class="r">\u20b95\.00<\/td>/);
});

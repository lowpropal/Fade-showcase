(function (root) {
  'use strict';

  function normalizeHeader(value) {
    var normalized = String(value == null ? '' : value).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return normalized === 'sales_saat_ini_pic' || normalized === 'sales_current_pic' ? 'sales_saat_ini' : normalized;
  }

  function normalizeName(value) {
    var name = String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
    if (name.toLocaleLowerCase('id-ID') === 'roland') name = 'Ronald';
    if (name.toLocaleLowerCase('id-ID') === 'sales_roland') name = 'sales_ronald';
    return name.toLocaleLowerCase('id-ID');
  }

  var KNOWN_SALES_IDS = {
    aru: 'SLS-ARU', ismail: 'SLS-ISM', nurdin: 'SLS-NUR', niko: 'SLS-NIK',
    dimas: 'SLS-DIM', aryo: 'SLS-ARY', risma: 'SLS-RIS', ronald: 'SLS-ROL',
    roland: 'SLS-ROL', akim: 'SLS-AKI', aldy: 'SLS-ALD', mey: 'SLS-MEY',
    'sales bandung (tba)': 'SLS-TBA'
  };
  var KNOWN_SALES_USERNAMES = {
    aru: 'sm_fade', ismail: 'sales_ismail', nurdin: 'sales_nurdin', niko: 'sales_niko',
    dimas: 'sales_dimas', aryo: 'sales_aryo', risma: 'sales_risma', ronald: 'sales_ronald',
    roland: 'sales_ronald', akim: 'sales_akim', aldy: 'sales_aldy', mey: 'sales_mey'
  };
  var HISTORICAL_SALES = new Set(['ismail', 'dimas', 'aryo', 'risma', 'mey']);

  function generatedSalesId(name) {
    var normalized = normalizeName(name);
    var hash = 2166136261;
    for (var i = 0; i < normalized.length; i++) {
      hash ^= normalized.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'SLS-X-' + (hash >>> 0).toString(36).toUpperCase();
  }

  function buildSalesMap(salesList) {
    var map = new Map();
    var priorities = new Map();
    Object.keys(KNOWN_SALES_IDS).forEach(function (name) {
      map.set(normalizeName(name), KNOWN_SALES_IDS[name]);
    });
    (salesList || []).forEach(function (sales) {
      if (!sales || !sales.id) return;
      [sales.name, sales.salesName, sales.username].forEach(function (name) {
        var key = normalizeName(name);
        if (!key) return;
        var canonicalLabel = normalizeName(sales.name) === key;
        var priority = canonicalLabel && String(sales.name || '').trim().toLocaleLowerCase('id-ID') === 'ronald' ? 3 : (canonicalLabel ? 2 : 1);
        if (!priorities.has(key) || priority > priorities.get(key)) {
          map.set(key, sales.id);
          priorities.set(key, priority);
        }
      });
    });
    return map;
  }

  function buildSalesRoster(workbookRows, salesList) {
    var names = new Map();
    var existing = Array.isArray(salesList) ? salesList : [];
    function addName(value) {
      var name = String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
      var key = normalizeName(name);
      if (!key || key === 'no sales') return;
      names.set(key, key === 'roland' ? 'Ronald' : name);
    }
    function collect(sheetName, required, fields) {
      var rows = workbookRows && workbookRows[sheetName];
      if (!Array.isArray(rows)) return;
      var header = findHeader(rows, required);
      if (!header) return;
      fields.forEach(function (field) {
        var index = header.indexes[field];
        if (index == null) return;
        for (var i = header.rowIndex + 1; i < rows.length; i++) addName(rows[i] && rows[i][index]);
      });
    }
    collect('Invoice_Collection', ['invoice_id'], ['sales_historis', 'sales_saat_ini', 'sales_kpi_order', 'sales_kpi_pembayaran', 'sales_kpi', 'pic_performance']);
    collect('Sales_Monthly', ['sales'], ['sales']);
    collect('Consignment_Saldo', ['client_id'], ['sales_saat_ini']);
    collect('Client_Reward_Tracking', ['reward_id'], ['pic_collection']);
    collect('Payment_Ledger', ['sales_penagih'], ['sales_penagih']);

    var existingById = new Map(existing.map(function (sales) { return [String(sales.id || ''), sales]; }));
    var salesMap = buildSalesMap(existing);
    return Array.from(names.entries()).map(function (entry) {
      var key = entry[0];
      var name = entry[1];
      var id = salesMap.get(key) || KNOWN_SALES_IDS[key] || generatedSalesId(name);
      var current = existingById.get(id);
      return Object.assign({}, current || {}, {
        id: id,
        name: name,
        username: (current && current.username) || KNOWN_SALES_USERNAMES[key] || ('sales_' + key.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')),
        active: current && current.active != null ? current.active : Boolean(KNOWN_SALES_IDS[key] && !HISTORICAL_SALES.has(key)),
        targetMonthly: current && current.targetMonthly != null ? current.targetMonthly : 0,
        data: current && current.data ? current.data : {}
      });
    });
  }

  function findHeader(rows, required) {
    for (var i = 0; i < Math.min(rows.length, 10); i++) {
      var row = rows[i] || [];
      var indexes = {};
      row.forEach(function (value, index) { indexes[normalizeHeader(value)] = index; });
      if (required.every(function (key) { return indexes[key] != null; })) return { rowIndex: i, indexes: indexes };
    }
    return null;
  }

  function prepareInvoiceRows(rawRows, salesList) {
    if (!Array.isArray(rawRows)) throw new Error('Sheet Invoice_Collection tidak terbaca.');
    var rows = rawRows.map(function (row) { return Array.isArray(row) ? row.slice() : []; });
    var header = findHeader(rows, ['invoice_id']);
    if (!header) return rows;
    if (header.indexes.sales_kpi_order == null || header.indexes.sales_kpi_pembayaran == null || header.indexes.sales_saat_ini == null) {
      throw new Error('Invoice_Collection wajib memuat kolom Sales_KPI_Order, Sales_KPI_Pembayaran, dan Sales_Saat_Ini (PIC saat ini) secara terpisah.');
    }
    var salesMap = buildSalesMap(salesList);
    var salesNameIndex = header.indexes.sales_saat_ini;
    var salesIdIndex = header.indexes.sales_id;
    if (salesNameIndex == null) {
      if (salesIdIndex != null) return rows;
      throw new Error('Kolom Sales_KPI atau Sales_Saat_Ini tidak ditemukan di Invoice_Collection.');
    }
    if (salesIdIndex == null) {
      salesIdIndex = rows[header.rowIndex].length;
      rows[header.rowIndex][salesIdIndex] = 'Sales_ID';
    }
    for (var i = header.rowIndex + 1; i < rows.length; i++) {
      var row = rows[i];
      if (!row || !row.some(function (value) { return String(value == null ? '' : value).trim() !== ''; })) continue;
      var existingSalesId = String(row[salesIdIndex] == null ? '' : row[salesIdIndex]).trim();
      var mappedExistingId = salesMap.get(normalizeName(existingSalesId));
      var salesName = normalizeName(row[salesNameIndex]);
      var mappedCurrentId = salesMap.get(salesName) || (salesName && salesName !== 'no sales' ? generatedSalesId(row[salesNameIndex]) : '');
      if (salesName === 'no sales') {
        row[salesIdIndex] = '';
        continue;
      }
      var existingIdIsKnown = !!mappedExistingId || (existingSalesId && (salesList || []).some(function (sales) { return sales && String(sales.id || '') === existingSalesId; }));
      var existingCanonicalId = mappedExistingId || (existingIdIsKnown ? existingSalesId : '');
      row[salesIdIndex] = mappedCurrentId || (existingIdIsKnown ? existingCanonicalId : '');
    }
    return rows;
  }

  function parseMonth(value) {
    var raw = String(value == null ? '' : value).trim();
    var match = raw.match(/^(\d{4})[-/](\d{1,2})(?:[-/].*)?$/);
    if (match) {
      var month = Number(match[2]);
      if (month >= 1 && month <= 12) return match[1] + '-' + String(month).padStart(2, '0');
    }
    if (/^\d{5}(?:\.\d+)?$/.test(raw)) {
      var date = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(raw)) * 86400000);
      return date.toISOString().slice(0, 7);
    }
    if (root.FADE_VALIDATOR && typeof root.FADE_VALIDATOR.parseDateIso === 'function') {
      var iso = root.FADE_VALIDATOR.parseDateIso(raw);
      if (iso) return iso.slice(0, 7);
    }
    return null;
  }

  function parseSalesTargets(rawRows, salesList) {
    if (!Array.isArray(rawRows)) return null;
    var header = findHeader(rawRows, ['periode', 'sales', 'target_pcs']);
    if (!header) throw new Error('Header Periode, Sales, atau Target_PCS tidak ditemukan di Sales_Monthly.');

    var salesMap = buildSalesMap(salesList);
    var targets = [];
    var keys = new Set();
    var issues = [];
    for (var i = header.rowIndex + 1; i < rawRows.length; i++) {
      var row = rawRows[i] || [];
      if (!row.some(function (value) { return String(value == null ? '' : value).trim() !== ''; })) continue;
      var name = String(row[header.indexes.sales] || '').trim();
      var salesId = salesMap.get(normalizeName(name)) || (name ? generatedSalesId(name) : '');
      var period = parseMonth(row[header.indexes.periode]);
      var rawTarget = row[header.indexes.target_pcs];
      var targetSet = rawTarget != null && String(rawTarget).trim() !== '';
      var rowIssues = [];
      if (!salesId) rowIssues.push('nama Sales kosong');
      if (!period) rowIssues.push('nilai Periode tidak valid');
      if (rowIssues.length) {
        issues.push('baris ' + (i + 1) + (name ? ' (' + name + (period ? ', ' + period : '') + ')' : '') + ': ' + rowIssues.join('; '));
        continue;
      }
      var target = targetSet ? root.FADE_VALIDATOR.parseNumber(rawTarget) : null;
      if (targetSet && (target == null || target < 0 || !Number.isInteger(target))) {
        issues.push('baris ' + (i + 1) + ' (' + name + ', ' + period + '): Target_PCS harus berupa bilangan bulat nol atau lebih');
        continue;
      }
      var key = salesId + '|' + period;
      if (keys.has(key)) {
        issues.push('baris ' + (i + 1) + ': target ganda untuk ' + name + ' pada ' + period);
        continue;
      }
      keys.add(key);
      function metric(headerName) {
        var index = header.indexes[headerName];
        return index == null ? null : root.FADE_VALIDATOR.parseNumber(row[index]);
      }
      targets.push({
        key: key,
        target: target,
        targetSet: targetSet,
        salesId: salesId,
        salesName: name,
        period: period,
        data: {
          salesName: name,
          targetSet: targetSet,
          salesType: String(row[header.indexes.jenis_sales] || '').trim(),
          qty: metric('qty_terjual'),
          revenue: metric('revenue_idr'),
          paid: metric('terbayar_idr'),
          outstanding: metric('outstanding_idr'),
          invoiceCount: metric('invoice_count'),
          clientCount: metric('client_count'),
          sourceRow: row.slice(),
          sourceHeaders: (rawRows[header.rowIndex] || []).slice()
        }
      });
    }
    if (issues.length) throw new Error('Validasi Sales_Monthly menemukan ' + issues.length + ' masalah: ' + issues.slice(0, 12).join(' | ') + (issues.length > 12 ? ' | dan ' + (issues.length - 12) + ' masalah lain.' : '.'));
    if (!targets.length) throw new Error('Sheet Sales_Monthly tidak memuat target yang dapat diimpor.');
    return targets;
  }

  function readSheetObjects(rawRows, requiredHeaders) {
    if (!Array.isArray(rawRows)) throw new Error('Sheet tidak terbaca.');
    var header = findHeader(rawRows, requiredHeaders);
    if (!header) throw new Error('Header sheet tidak sesuai dengan Master FADE.');
    return rawRows.slice(header.rowIndex + 1).map(function (row, offset) {
      return { row: row, sourceRow: header.rowIndex + offset + 2 };
    }).filter(function (entry) {
      var row = entry.row;
      return row && row.some(function (value) { return String(value == null ? '' : value).trim() !== ''; });
    }).map(function (entry) {
      var row = entry.row;
      var item = {};
      Object.keys(header.indexes).forEach(function (key) { item[key] = row[header.indexes[key]]; });
      item._sourceRow = entry.sourceRow;
      item._sourceValues = row.slice();
      item._sourceHeaders = (rawRows[header.rowIndex] || []).slice();
      return item;
    });
  }

  function parseInvoiceDetails(rawRows) {
    var items = readSheetObjects(rawRows, ['invoice_id', 'sku', 'qty', 'net_idr']);
    var byInvoice = {};
    items.forEach(function (item) {
      var id = String(item.invoice_id || '').trim();
      if (!id) return;
      if (!byInvoice[id]) byInvoice[id] = [];
      byInvoice[id].push({
        sku: String(item.sku || '').trim(),
        name: String(item.nama_produk || '').trim(),
        category: String(item.kategori || '').trim(),
        status: String(item.status_baris || 'Terjual').trim(),
        qty: Number(item.qty || 0),
        unitPrice: Number(item.harga_satuan_idr || 0),
        subtotal: Number(item.net_idr || 0),
        discount: Number(item.potongan_baris_idr || 0),
        note: String(item.catatan || '').trim(),
        sourceRow: item._sourceValues,
        sourceHeaders: item._sourceHeaders
      });
    });
    return byInvoice;
  }

  function parsePaymentLedger(ledgerRows, allocationRows, invoiceRows, invoiceDetails, salesList) {
    if (!Array.isArray(ledgerRows)) return null;
    var transactions = readSheetObjects(ledgerRows, ['payment_id', 'invoice_id', 'tanggal_pembayaran', 'nominal_idr', 'sales_penagih']);
    var allocations = Array.isArray(allocationRows)
      ? readSheetObjects(allocationRows, ['payment_id', 'sku', 'qty_dibayar'])
      : [];
    var invoiceHeader = findHeader(invoiceRows || [], ['invoice_id', 'terbayar_idr']);
    if (!invoiceHeader) throw new Error('Ledger pembayaran membutuhkan header Invoice_ID dan Terbayar_IDR yang valid di Invoice_Collection untuk rekonsiliasi nominal.');

    var invoices = new Map();
    for (var i = invoiceHeader.rowIndex + 1; i < invoiceRows.length; i++) {
      var row = invoiceRows[i] || [];
      var id = String(row[invoiceHeader.indexes.invoice_id] || '').trim();
      if (!id) continue;
      invoices.set(id, {
        paidTotal: Number(root.FADE_VALIDATOR.parseNumber(row[invoiceHeader.indexes.terbayar_idr]) || 0),
        items: (invoiceDetails && invoiceDetails[id]) || []
      });
    }
    var salesMap = buildSalesMap(salesList);
    var issues = [];
    var paymentById = new Map();
    var paidByInvoice = new Map();
    var paidQtyBySku = new Map();
    var ledger = transactions.map(function (item) {
      var paymentId = String(item.payment_id || '').trim();
      var invoiceId = String(item.invoice_id || '').trim();
      var date = root.FADE_VALIDATOR.parseDateIso(item.tanggal_pembayaran);
      var amount = root.FADE_VALIDATOR.parseNumber(item.nominal_idr);
      var collectorName = String(item.sales_penagih || '').trim();
      var collectorId = salesMap.get(normalizeName(collectorName)) || (collectorName ? generatedSalesId(collectorName) : '');
      if (!paymentId) issues.push('baris ' + item._sourceRow + ': Payment_ID kosong');
      if (!invoiceId || !invoices.has(invoiceId)) issues.push('baris ' + item._sourceRow + ': Invoice_ID "' + (invoiceId || '(kosong)') + '" tidak ditemukan');
      if (!date) issues.push('baris ' + item._sourceRow + ': Tanggal_Pembayaran tidak valid');
      if (amount == null || amount <= 0) issues.push('baris ' + item._sourceRow + ': Nominal_IDR harus lebih besar dari nol');
      if (!collectorId) issues.push('baris ' + item._sourceRow + ': Sales penagih "' + (collectorName || '(kosong)') + '" belum cocok dengan akun Sales');
      if (paymentId && paymentById.has(paymentId)) issues.push('baris ' + item._sourceRow + ': Payment_ID ganda "' + paymentId + '"');
      if (paymentId) paymentById.set(paymentId, null);
      if (invoiceId && amount != null && amount > 0) paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) || 0) + amount);
      return {
        id: paymentId,
        invoiceId: invoiceId,
        date: date,
        amount: amount,
        salesId: collectorId || '',
        salesName: collectorName,
        allocations: []
      };
    });
    var ledgerById = new Map(ledger.map(function (payment) { return [payment.id, payment]; }));
    allocations.forEach(function (item) {
      var paymentId = String(item.payment_id || '').trim();
      var sku = String(item.sku || '').trim();
      var qty = root.FADE_VALIDATOR.parseNumber(item.qty_dibayar);
      var payment = ledgerById.get(paymentId);
      if (!payment) {
        issues.push('baris ' + item._sourceRow + ': Payment_ID "' + (paymentId || '(kosong)') + '" tidak ditemukan pada Payment_Ledger');
        return;
      }
      if (!sku || qty == null || qty <= 0 || !Number.isInteger(qty)) {
        issues.push('baris ' + item._sourceRow + ': SKU wajib dan Qty_Dibayar harus berupa bilangan bulat lebih besar dari nol');
        return;
      }
      var invoice = invoices.get(payment.invoiceId);
      var product = invoice && invoice.items.find(function (detail) { return String(detail.sku || '').trim() === sku; });
      if (!product) {
        issues.push('baris ' + item._sourceRow + ': SKU "' + sku + '" tidak ditemukan pada detail invoice ' + payment.invoiceId);
        return;
      }
      var key = payment.invoiceId + '|' + sku;
      var nextQty = (paidQtyBySku.get(key) || 0) + qty;
      if (nextQty > Number(product.qty || 0)) {
        issues.push('baris ' + item._sourceRow + ': akumulasi Qty_Dibayar SKU ' + sku + ' melebihi QTY invoice ' + payment.invoiceId);
        return;
      }
      paidQtyBySku.set(key, nextQty);
      payment.allocations.push({ sku: sku, qty: qty });
    });
    paidByInvoice.forEach(function (amount, invoiceId) {
      var sourcePaid = invoices.get(invoiceId).paidTotal;
      if (sourcePaid != null && Math.abs(amount - sourcePaid) > 1) {
        issues.push('Invoice ' + invoiceId + ': total ledger Rp ' + amount.toLocaleString('id-ID') + ' tidak sama dengan Terbayar_IDR Rp ' + sourcePaid.toLocaleString('id-ID'));
      }
    });
    invoices.forEach(function (invoice, invoiceId) {
      if (invoice.paidTotal > 0 && !paidByInvoice.has(invoiceId)) {
        issues.push('Invoice ' + invoiceId + ': Terbayar_IDR Rp ' + invoice.paidTotal.toLocaleString('id-ID') + ' belum memiliki transaksi di Payment_Ledger');
      }
    });
    if (issues.length) throw new Error('Validasi Payment_Ledger menemukan ' + issues.length + ' masalah: ' + issues.slice(0, 10).join(' | ') + (issues.length > 10 ? ' | dan ' + (issues.length - 10) + ' masalah lain.' : '.'));
    return ledger;
  }

  function parseProductSummary(rawValue) {
    var raw = String(rawValue == null ? '' : rawValue).trim();
    if (!raw || raw.indexOf('|') < 0) return [];
    return raw.split(/\s*;\s*/).map(function (entry) {
      var parts = entry.split('|').map(function (part) { return part.trim(); });
      if (!parts[0]) return null;
      var identity = parts[0].match(/^(\S+)\s+([A-Z])\s+(.+)$/);
      var unitPriceLabel = (parts[3] || '').replace(/^@\s*/, '').trim();
      var subtotalLabel = (parts[4] || '').replace(/^net\s*/i, '').trim();
      var qtyMatch = String(parts[2] || '').match(/(-?\d[\d.,]*)/);
      return {
        sku: identity ? identity[1] : '',
        name: identity ? identity[3] : parts[0],
        status: parts[1] || 'Terjual',
        qty: qtyMatch ? Number(root.FADE_VALIDATOR.parseNumber(qtyMatch[1]) || 0) : 0,
        unitPrice: root.FADE_VALIDATOR.parseNumber(unitPriceLabel) || 0,
        unitPriceLabel: unitPriceLabel,
        subtotal: root.FADE_VALIDATOR.parseNumber(subtotalLabel) || 0,
        subtotalLabel: subtotalLabel
      };
    }).filter(Boolean);
  }

  function parseConsignmentBalances(rawRows, salesList, storeSummaryRows, options) {
    options = options || {};
    var rows = readSheetObjects(rawRows, ['client_id', 'nama_toko', 'sku', 'qty_sisa']);
    var salesByName = buildSalesMap(salesList);
    var storeSummaryByClient = new Map();
    if (Array.isArray(storeSummaryRows)) {
      readSheetObjects(storeSummaryRows, ['client_id', 'nama_toko', 'qty_titip']).forEach(function (summaryRow) {
        var summaryClientId = String(summaryRow.client_id || '').trim();
        if (!summaryClientId) return;
        var optionalNumber = function (value) {
          return value == null || String(value).trim() === '' ? null : root.FADE_VALIDATOR.parseNumber(value);
        };
        storeSummaryByClient.set(summaryClientId, {
          qtyConsigned: Number(summaryRow.qty_titip || 0),
          qtyPaid: Number(summaryRow.qty_terbayar || 0),
          qtyRemaining: Number(summaryRow.qty_sisa || 0),
          valueConsigned: optionalNumber(summaryRow.subtotal_awal_idr),
          valuePaid: optionalNumber(summaryRow.nilai_terbayar_idr),
          valueRemaining: optionalNumber(summaryRow.subtotal_sisa_idr),
          status: String(summaryRow.status_bayar || '').trim()
        });
      });
    }
    // The approved five-sheet master has no separate Ringkasan_Toko sheet.
    // Build the quantity and remaining-value totals from its SKU rows instead
    // of leaving the store-level summary fields empty.
    var sourceTotalsByClient = new Map();
    rows.forEach(function (row) {
      var clientId = String(row.client_id || '').trim();
      if (!clientId) return;
      var totals = sourceTotalsByClient.get(clientId) || {
        qtyConsigned: 0, qtyPaid: 0, qtyRemaining: 0, valueRemaining: 0
      };
      totals.qtyConsigned += root.FADE_VALIDATOR.parseNumber(row.qty_titip) || 0;
      totals.qtyPaid += root.FADE_VALIDATOR.parseNumber(row.qty_terbayar) || 0;
      totals.qtyRemaining += root.FADE_VALIDATOR.parseNumber(row.qty_sisa) || 0;
      totals.valueRemaining += root.FADE_VALIDATOR.parseNumber(row.subtotal_sisa_idr) || 0;
      sourceTotalsByClient.set(clientId, totals);
    });
    sourceTotalsByClient.forEach(function (totals, clientId) {
      if (storeSummaryByClient.has(clientId)) return;
      storeSummaryByClient.set(clientId, {
        qtyConsigned: totals.qtyConsigned,
        qtyPaid: totals.qtyPaid,
        qtyRemaining: totals.qtyRemaining,
        valueConsigned: null,
        valuePaid: null,
        valueRemaining: totals.valueRemaining,
        status: consignmentPaymentStatus(totals.qtyConsigned, totals.qtyPaid, totals.qtyRemaining)
      });
    });
    var salesIssues = [];
    var parsedRows = rows.map(function (row) {
      var clientId = String(row.client_id || '').trim();
      var sku = String(row.sku || '').trim();
      var salesName = String(row.sales_saat_ini || '').trim();
      var salesId = salesByName.get(normalizeName(salesName)) || (salesName && normalizeName(salesName) !== 'no sales' ? generatedSalesId(salesName) : '');
      var unassignedTemporaryStore = /^(?:TMP|TEMP)[-_]/i.test(clientId) && !salesName;
      var unassignedNoSales = normalizeName(salesName) === 'no sales';
      var missingSales = !salesName && !unassignedTemporaryStore;
      var unmappedSales = !!salesName && !salesId && !unassignedTemporaryStore && !unassignedNoSales;
      if (missingSales || (unmappedSales && !options.allowUnmappedSales)) {
        salesIssues.push('baris ' + row._sourceRow + ' (' + clientId + '): kolom "Sales_Saat_Ini_PIC" berisi PIC "' + (salesName || '(kosong)') + '" yang belum cocok dengan akun Sales');
        return null;
      }
      var quantities = [row.qty_titip, row.qty_terbayar, row.qty_retur_rusak, row.qty_sisa];
      if (quantities.some(function (value) {
        if (value == null || String(value).trim() === '') return false;
        var parsed = root.FADE_VALIDATOR.parseNumber(value);
        return parsed == null || !Number.isInteger(parsed) || parsed < 0;
      })) {
        throw new Error('Consignment_Saldo baris ' + row._sourceRow + ': Qty_Titip, Qty_Terbayar, Qty_Retur_Rusak, dan Qty_Sisa harus berupa bilangan bulat nol atau lebih.');
      }
      var physicalQty = row.qty_hitung_fisik == null || String(row.qty_hitung_fisik).trim() === '' ? null : root.FADE_VALIDATOR.parseNumber(row.qty_hitung_fisik);
      if (physicalQty != null && (!Number.isInteger(physicalQty) || physicalQty < 0)) {
        throw new Error('Consignment_Saldo baris ' + row._sourceRow + ': Qty_Hitung_Fisik harus berupa bilangan bulat nol atau lebih.');
      }
      var remainingValue = row.subtotal_sisa_idr == null || String(row.subtotal_sisa_idr).trim() === '' ? 0 : root.FADE_VALIDATOR.parseNumber(row.subtotal_sisa_idr);
      if (remainingValue == null || remainingValue < 0) {
        throw new Error('Consignment_Saldo baris ' + row._sourceRow + ': Subtotal_Sisa_IDR harus berupa angka nol atau lebih.');
      }
      var storeSummary = storeSummaryByClient.get(clientId) || {};
      return {
        id: clientId + ':' + sku + ':' + row._sourceRow,
        _sourceRow: row._sourceRow,
        clientId: clientId,
        storeName: String(row.nama_toko || '').trim(),
        salesName: unassignedTemporaryStore || unassignedNoSales || unmappedSales ? 'Belum ditentukan' : (salesName.toLocaleLowerCase('id-ID') === 'roland' ? 'Ronald' : salesName),
        salesId: unassignedTemporaryStore || unassignedNoSales || unmappedSales ? null : (salesId || null),
        salesMappingStatus: unmappedSales ? 'unmapped' : (unassignedTemporaryStore || unassignedNoSales ? 'unassigned' : 'assigned'),
        sourceSalesName: unmappedSales ? salesName : null,
        sku: sku,
        productName: String(row.nama_produk || '').trim(),
        category: String(row.kategori || '').trim(),
        qtyConsigned: root.FADE_VALIDATOR.parseNumber(row.qty_titip) || 0,
        qtyPaid: root.FADE_VALIDATOR.parseNumber(row.qty_terbayar) || 0,
        qtyReturned: root.FADE_VALIDATOR.parseNumber(row.qty_retur_rusak) || 0,
        qtyRemaining: root.FADE_VALIDATOR.parseNumber(row.qty_sisa) || 0,
        remainingValue: remainingValue,
        storeQtyConsigned: storeSummary.qtyConsigned,
        storeQtyPaid: storeSummary.qtyPaid,
        storeQtyRemaining: storeSummary.qtyRemaining,
        storeValueConsigned: storeSummary.valueConsigned,
        storeValuePaid: storeSummary.valuePaid,
        storeValueRemaining: storeSummary.valueRemaining,
        storePaymentStatus: storeSummary.status || String(row.status_bayar || '').trim() || consignmentPaymentStatus(
          storeSummary.qtyConsigned != null ? storeSummary.qtyConsigned : (root.FADE_VALIDATOR.parseNumber(row.qty_titip) || 0),
          storeSummary.qtyPaid != null ? storeSummary.qtyPaid : (root.FADE_VALIDATOR.parseNumber(row.qty_terbayar) || 0),
          storeSummary.qtyRemaining != null ? storeSummary.qtyRemaining : (root.FADE_VALIDATOR.parseNumber(row.qty_sisa) || 0)
        ),
        physicalQty: physicalQty,
        stockStatus: String(row.status_stok || '').trim(),
        sourceRow: row._sourceValues,
        sourceHeaders: row._sourceHeaders,
        sourceNote: [String(row.catatan || '').trim(), unmappedSales ? 'PIC sumber belum terdaftar: ' + salesName : ''].filter(Boolean).join(' · '),
        temporaryStoreId: /^(?:TMP|TEMP)[-_]/i.test(clientId),
        source: 'FADE_Master_Consignment_FINAL'
      };
    }).filter(function (row) { return row && row.clientId && row.sku && row.storeName; });
    if (salesIssues.length) throw new Error('Validasi PIC Consignment_Saldo menemukan ' + salesIssues.length + ' masalah: ' + salesIssues.slice(0, 10).join(' | ') + (salesIssues.length > 10 ? ' | dan ' + (salesIssues.length - 10) + ' masalah lain.' : '.'));
    return parsedRows;
  }

  function consignmentPaymentStatus(qtyConsigned, qtyPaid, qtyRemaining) {
    var paid = Number(qtyPaid || 0);
    var remaining = Number(qtyRemaining || 0);
    if (paid > 0 && remaining <= 0) return 'Lunas';
    if (paid > 0) return 'Bayar Sebagian';
    return 'Belum Dibayar';
  }

  function validateRewardInvoiceReferences(rewards, invoiceIds) {
    var knownInvoices = invoiceIds instanceof Set ? invoiceIds : new Set(invoiceIds || []);
    var issues = [];
    (rewards || []).forEach(function (reward, index) {
      var refs = [];
      if (reward.primaryInvoiceId) refs.push(reward.primaryInvoiceId);
      String(reward.relatedInvoiceIds || '').split(/[;,\n|]+/).forEach(function (value) {
        var id = value.trim();
        if (id) refs.push(id);
      });
      Array.from(new Set(refs)).forEach(function (invoiceId) {
        if (!knownInvoices.has(invoiceId)) issues.push({
          rewardIndex: index,
          row: index + 2,
          rewardId: reward.rewardId || '(Reward_ID kosong)',
          invoiceId: invoiceId
        });
      });
    });
    return issues;
  }

  function suggestRewardInvoiceReferenceRepairs(rewards, invoiceRecords, issues) {
    var issueCountsByReward = new Map();
    (issues || []).forEach(function (issue) {
      issueCountsByReward.set(issue.rewardIndex, (issueCountsByReward.get(issue.rewardIndex) || 0) + 1);
    });
    return (issues || []).map(function (issue) {
      var reward = (rewards || [])[issue.rewardIndex];
      if (!reward || issueCountsByReward.get(issue.rewardIndex) !== 1) {
        return Object.assign({}, issue, { suggestedInvoiceId: null });
      }
      var clientId = String(reward.clientId || '').trim();
      var storeName = String(reward.storeName || '').trim().toLocaleLowerCase('id-ID');
      var sourceMonth = String(reward.sourceInvoiceMonth || '').trim().slice(0, 7);
      var sourceValue = Number(reward.sourceInvoiceValue || 0);
      if (!clientId || !storeName || !/^\d{4}-\d{2}$/.test(sourceMonth)) {
        return Object.assign({}, issue, { suggestedInvoiceId: null });
      }
      var candidates = (invoiceRecords || []).filter(function (invoice) {
        var invoiceId = String(invoice.invoice_id || '').trim();
        var invoiceDate = String(invoice.invoice_date || '').slice(0, 7);
        var invoiceClientId = String(invoice.store_id || invoice.client_id || '').trim();
        var invoiceStore = String(invoice.store_name || '').trim().toLocaleLowerCase('id-ID');
        var invoiceValue = Number(invoice.invoice_total_idr || 0);
        return invoiceId && invoiceClientId === clientId && invoiceStore === storeName && invoiceDate === sourceMonth &&
          (sourceValue <= 0 || Math.abs(invoiceValue - sourceValue) <= 1);
      });
      return Object.assign({}, issue, { suggestedInvoiceId: candidates.length === 1 ? candidates[0].invoice_id : null });
    });
  }

  root.FADE_MASTER_IMPORTER = {
    buildSalesRoster: buildSalesRoster,
    prepareInvoiceRows: prepareInvoiceRows,
    parseSalesTargets: parseSalesTargets,
    parseInvoiceDetails: parseInvoiceDetails,
    parsePaymentLedger: parsePaymentLedger,
    parseProductSummary: parseProductSummary,
    parseConsignmentBalances: parseConsignmentBalances,
    consignmentPaymentStatus: consignmentPaymentStatus,
    validateRewardInvoiceReferences: validateRewardInvoiceReferences,
    suggestRewardInvoiceReferenceRepairs: suggestRewardInvoiceReferenceRepairs
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

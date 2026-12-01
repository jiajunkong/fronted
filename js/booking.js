/* ==========================================================
   booking.js —— 客服预订模块
   数据策略：优先调后端接口（http://127.0.0.1:8080/api/bookings），
            后端没启动时自动降级到 localStorage，双击打开也能演示。
   依赖：jQuery
   ========================================================== */
(function ($) {
  'use strict';

  /* ---------- 配置 ---------- */
  var API_BASE = 'https://hotel-backend-vfso.onrender.com/api/bookings';
  var CURRENCY = '¥';
  var STORAGE_KEY = 'max_booking_orders';
  var MAX_QTY = 5;

  // 项目：单价 + 计价单位（与后端 BookingService.ITEMS 保持一致）
  var ITEMS = {
    '标准间':           { price: 200, unit: '晚' },
    '豪华间':           { price: 500, unit: '晚' },
    '高级间':           { price: 900, unit: '晚' },
    '精致西式套餐':     { price: 200, unit: '份' },
    '海鲜盛宴':         { price: 500, unit: '份' },
    '私人定制晚宴':     { price: 900, unit: '份' },
    '无边泳池与水上乐园': { price: 80,  unit: '人' },
    '健身中心与网球场': { price: 60,  unit: '人' },
    'SPA 与养生中心':   { price: 380, unit: '人' }
  };

  // null = 还没探测过；true = 用接口；false = 用本地
  var serverMode = null;

  /* ---------- 工具 ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function toDateStr(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function todayStr() {
    var d = new Date();
    return toDateStr(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
  }

  function normDate(s) {
    if (!s) return '';
    s = $.trim(String(s)).replace(/[.\/]/g, '-');
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return '';
    return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
  }

  function parseDate(s) {
    if (!s) return null;
    var p = s.split('-');
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }

  function nightsBetween(a, b) {
    var d1 = parseDate(a), d2 = parseDate(b);
    if (!d1 || !d2) return 0;
    return Math.round((d2 - d1) / 86400000);
  }

  function money(n) { return CURRENCY + Number(n || 0).toLocaleString('zh-CN'); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showErr(id, on) { $('#' + id).toggleClass('show', !!on); }
  function markInput($el, bad) { $el.toggleClass('bk-invalid', !!bad); }

  /* ---------- 本地存储（兜底） ---------- */
  function loadLocal() {
    try {
      var list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return $.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function saveLocal(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function makeLocalOrderNo() {
    var d = new Date();
    return 'MAX' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate())
      + Math.floor(1000 + Math.random() * 9000);
  }

  function localCreate(payload) {
    var order = $.extend({}, payload, {
      no: makeLocalOrderNo(),
      status: '待确认',
      createdAt: new Date().toISOString()
    });
    var list = loadLocal();
    list.unshift(order);
    saveLocal(list);
    return order;
  }

  function localCancel(no) {
    var list = loadLocal(), found = false;
    $.each(list, function (_, o) {
      if (o.no === no) { o.status = '已取消'; found = true; }
    });
    saveLocal(list);
    return found;
  }

  /* ---------- 接口调用（失败自动降级） ---------- */
  function authHeaders() {
    var t = '';
    try { t = localStorage.getItem('max_token') || ''; } catch (e) {}
    return t ? { Authorization: 'Bearer ' + t } : {};
  }

  function listOrders(phone) {
    return new Promise(function (resolve) {
      if (serverMode === false) return resolve(loadLocal());

      var hasToken = !!authHeaders().Authorization;
      var url = hasToken
        ? API_BASE + '/mine'
        : (API_BASE + (phone ? '?phone=' + encodeURIComponent(phone) : ''));

      $.ajax({ url: url, method: 'GET', dataType: 'json', timeout: 3000, headers: authHeaders() })
        .done(function (list) { serverMode = true; resolve(list || []); })
        .fail(function () { serverMode = false; resolve(loadLocal()); });
    });
  }

  function createOrder(payload) {
    return new Promise(function (resolve, reject) {
      if (serverMode === false) return resolve(localCreate(payload));

      $.ajax({
        url: API_BASE,
        method: 'POST',
        contentType: 'application/json; charset=utf-8',
        data: JSON.stringify(payload),
        dataType: 'json',
        timeout: 5000,
        headers: authHeaders()
      })
        .done(function (o) { serverMode = true; resolve(o); })
        .fail(function (xhr) {
          if (xhr.status === 401) {
            serverMode = true;
            window.alert('登录已失效，请重新登录');
            window.location.href = 'my.html?redirect=' +
              encodeURIComponent('booking.html' + window.location.search);
            return;
          }
          if (xhr.status === 400 && xhr.responseJSON && xhr.responseJSON.message) {
            serverMode = true;
            return reject({ message: xhr.responseJSON.message });
          }
          // 服务器没开 → 本地兜底
          serverMode = false;
          resolve(localCreate(payload));
        });
    });
  }

  function cancelOrder(no) {
    return new Promise(function (resolve) {
      if (serverMode === false) return resolve(localCancel(no));

      $.ajax({ url: API_BASE + '/' + encodeURIComponent(no) + '/cancel', method: 'POST', timeout: 3000, headers: authHeaders() })
        .done(function () { resolve(true); })
        .fail(function () { resolve(localCancel(no)); });
    });
  }

  /* ---------- 页面元素 ---------- */
  var $item = $('#bkItem'),
      $in = $('#bkIn'),
      $out = $('#bkOut'),
      $qty = $('#bkQty'),
      $name = $('#bkName'),
      $phone = $('#bkPhone'),
      $note = $('#bkNote'),
      $form = $('#bkForm'),
      $submit = $('#bkSubmit'),
      $source = $('#bkDataSource');

  var hasForm = $form.length > 0;

  if (hasForm) {
    $.each(ITEMS, function (key, cfg) {
      $item.append($('<option>').val(key).text(key + '（' + money(cfg.price) + ' / ' + cfg.unit + '）'));
    });

    var today = todayStr();
    $in.attr('min', today);
    $out.attr('min', today);
  }

  // URL 参数预填
  var q = (function () {
    var out = {}, s = window.location.search.replace(/^\?/, '');
    if (!s) return out;
    $.each(s.split('&'), function (_, pair) {
      if (!pair) return;
      var kv = pair.split('=');
      out[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' '));
    });
    return out;
  })();

  function currentKey() {
    var k = $item.val();
    return ITEMS[k] ? k : '标准间';
  }

  function isStay() { return ITEMS[currentKey()].unit === '晚'; }

  if (hasForm) {
    if (q.item && ITEMS[q.item]) { $item.val(q.item); }
    if (q.in) { $in.val(normDate(q.in)); }
    if (q.out) { $out.val(normDate(q.out)); }
    if (q.num) {
      var n = parseInt(q.num, 10);
      if (n >= 1 && n <= MAX_QTY) { $qty.val(n); }
    }

    // 未登录时显示提示条（不自动填姓名/手机号，避免填成账号信息）
    if (!authHeaders().Authorization) {
      $('#bkLoginTip').show();
      $('#bkOrdersSection').hide();
    }
  }

  /* ---------- 算价与摘要 ---------- */
  function calc() {
    if (!hasForm) return;

    var key = currentKey(),
        cfg = ITEMS[key],
        qty = parseInt($qty.val(), 10) || 1,
        stay = cfg.unit === '晚',
        nights = stay ? nightsBetween($in.val(), $out.val()) : 0,
        total = stay ? cfg.price * qty * (nights > 0 ? nights : 1) : cfg.price * qty;

    $('#sumItem').text(key);
    $('#sumPrice').text(money(cfg.price) + ' / ' + cfg.unit);
    $('#sumDateLabel').text(stay ? '入住 / 退房' : '使用日期');

    // 标题跟着项目类型走：客房 / 餐饮 / 娱乐
    var kind = cfg.unit === '晚' ? '您的客房' : (cfg.unit === '份' ? '您的餐饮' : '您的娱乐');
    $('#bkTitleText').text(kind);

    if (stay) {
      $('#sumDate').text($in.val() && $out.val() ? ($in.val() + ' → ' + $out.val()) : '未选择日期');
      $('#sumQty').text(qty + ' 间 × ' + (nights > 0 ? nights : 1) + ' 晚');
    } else {
      $('#sumDate').text($in.val() ? ('使用日期 ' + $in.val()) : '未选择日期（可选）');
      $('#sumQty').text(qty + ' ' + cfg.unit);
    }

    $('#sumTotal').text(money(total));
  }

  /* ---------- 校验 ---------- */
  function validate() {
    var ok = true,
        key = currentKey(),
        cfg = ITEMS[key],
        stay = cfg.unit === '晚',
        name = $.trim($name.val()),
        phone = $.trim($phone.val()),
        qty = parseInt($qty.val(), 10),
        nights = nightsBetween($in.val(), $out.val());

    showErr('errItem', !ITEMS[key]);
    if (!ITEMS[key]) ok = false;

    if (stay) {
      var badIn = !$in.val() || $in.val() < todayStr();
      var badOut = !$out.val() || nights <= 0;
      markInput($in, badIn); markInput($out, badOut);
      showErr('errIn', badIn); showErr('errOut', badOut);
      if (badIn || badOut) ok = false;
    } else {
      markInput($in, false); markInput($out, false);
      showErr('errIn', false); showErr('errOut', false);
      if ($in.val() && $out.val() && nights < 0) {
        markInput($out, true); showErr('errOut', true); ok = false;
      }
    }

    var badQty = !(qty >= 1 && qty <= MAX_QTY);
    markInput($qty, badQty); showErr('errQty', badQty);
    if (badQty) ok = false;

    var badName = name.length < 2;
    markInput($name, badName); showErr('errName', badName);
    if (badName) ok = false;

    var badPhone = !/^1[3-9]\d{9}$/.test(phone);
    markInput($phone, badPhone); showErr('errPhone', badPhone);
    if (badPhone) ok = false;

    if (!ok) {
      var $first = $('#bkForm .form-control.bk-invalid').first();
      if ($first.length && $first.offset()) {
        $('html, body').animate({ scrollTop: $first.offset().top - 120 }, 300);
        $first.trigger('focus');
      }
    }
    return ok;
  }

  /* ---------- 提交 ---------- */
  function showSuccess(order) {
    var masked = (order.phone || '').replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
    $('#bkSuccessNo').text(order.no);
    $('#bkSuccessText').text(
      order.name + ' 您好，' + order.item + ' 的预订已提交，客服会在 30 分钟内致电 ' + masked + ' 与您确认。'
    );
    $('#bkSuccess').addClass('show');
    if ($('#bkSuccess').offset()) {
      $('html, body').animate({ scrollTop: $('#bkSuccess').offset().top - 160 }, 400);
    }
  }

  if (hasForm) {
    $form.on('submit', function (e) {
      e.preventDefault();

      // 必须登录才能下单
      if (!authHeaders().Authorization) {
        window.alert('预订需要先登录，正在跳转到登录页…');
        window.location.href = 'my.html?redirect=' +
          encodeURIComponent('booking.html' + window.location.search);
        return;
      }

      if (!validate()) return;

      var key = currentKey(),
          cfg = ITEMS[key],
          stay = cfg.unit === '晚',
          qty = parseInt($qty.val(), 10),
          nights = stay ? Math.max(1, nightsBetween($in.val(), $out.val())) : 0;

      var payload = {
        item: key,
        unit: cfg.unit,
        price: cfg.price,
        qty: qty,
        nights: nights,
        checkin: $in.val() || null,
        checkout: $out.val() || null,
        total: stay ? cfg.price * qty * nights : cfg.price * qty,
        name: $.trim($name.val()),
        phone: $.trim($phone.val()),
        note: $.trim($note.val())
      };

      $submit.prop('disabled', true).text('提交中…');

      createOrder(payload).then(function (order) {
        showSuccess(order);
        $submit.prop('disabled', false).text('提交预订');

        $in.val(''); $out.val(''); $qty.val('1');
        $name.val(''); $phone.val(''); $note.val('');
        $form.find('.bk-invalid').removeClass('bk-invalid');
        $form.find('.bk-err').removeClass('show');
        calc();
        renderOrders();
      }).catch(function (err) {
        $submit.prop('disabled', false).text('提交预订');
        $('#bkServerErr').remove();
        $note.closest('.form-group').after(
          '<div class="bk-err show" id="bkServerErr">' +
          esc(err && err.message ? err.message : '提交失败，请稍后重试') + '</div>'
        );
      });
    });
  }

  /* ---------- 我的预订列表 ---------- */
  function renderOrders() {
    var $body = $('#bkOrderBody');
    if (!$body.length) return;

    // 未登录不查订单，也不显示订单区
    if (!authHeaders().Authorization) {
      $('#bkOrdersSection').hide();
      $('#bkDataSource').hide();
      return;
    }

    listOrders('').then(function (list) {
      var $table = $('#bkOrderTable'), $empty = $('#bkEmpty');

      $body.empty();
      if (!list.length) {
        $table.hide();
        $empty.show().text('还没有预订记录，填写上方表单即可预订。');
        if ($source.length) {
          $source.text(serverMode ? '数据来源：后端接口（MySQL）' : '数据来源：浏览器本地（未连接后端）');
        }
        return;
      }

      $empty.hide();
      $table.show();

      $.each(list, function (i, o) {
        var dateText = o.checkin ? (o.checkin + (o.checkout ? ' → ' + o.checkout : '')) : '—',
            qtyText = o.unit === '晚' ? (o.qty + ' 间 / ' + (o.nights || 1) + ' 晚') : (o.qty + ' ' + o.unit),
            cancelled = o.status === '已取消',
            $tr = $('<tr>');

        $tr.append($('<td>').text(o.no));
        $tr.append($('<td>').text(o.item));
        $tr.append($('<td>').text(dateText));
        $tr.append($('<td>').text(qtyText));
        $tr.append($('<td>').text(money(o.total)));
        $tr.append($('<td>').text(o.name + ' / ' + o.phone));
        $tr.append($('<td>').html('<span class="bk-tag">' + esc(o.status) + '</span>'));

        var $op = $('<td>');
        if (!cancelled) {
          $('<button type="button" class="bk-cancel">取消</button>')
            .on('click', function () {
              if (!window.confirm('确定取消订单 ' + o.no + ' 吗？')) return;
              cancelOrder(o.no).then(function () { renderOrders(); });
            })
            .appendTo($op);
        } else {
          $op.text('—');
        }
        $tr.append($op);
        $body.append($tr);
      });

      if ($source.length) {
        $source.text(serverMode ? '数据来源：后端接口（MySQL）' : '数据来源：浏览器本地（未连接后端）');
      }
    });
  }

  /* ---------- 事件 ---------- */
  if (hasForm) {
    $item.on('change', function () {
      var stay = isStay();
      $('#bkIn').closest('.form-group').find('label').html(
        (stay ? '入住日期' : '使用日期') + ' <span style="color:#e05b5b">*</span>'
      );
      $('#bkOut').closest('.form-group').find('label').html(
        (stay ? '退房日期' : '结束日期（可选）') + (stay ? ' <span style="color:#e05b5b">*</span>' : '')
      );
      calc();
    });

    $in.on('change', function () {
      var d = parseDate($in.val());
      if (d) {
        var next = new Date(d.getTime() + 86400000);
        $out.attr('min', toDateStr(next));
        if ($out.val() && $out.val() <= $in.val()) { $out.val(toDateStr(next)); }
      }
      calc();
    });

    $out.on('change', calc);
    $qty.on('change', calc);
    $name.on('blur', function () { markInput($name, $.trim($name.val()).length < 2); });
    $phone.on('blur', function () { markInput($phone, !/^1[3-9]\d{9}$/.test($.trim($phone.val()))); });

    $('#bkCsBtn').on('click', function () {
      $('#bkCsPanel').toggleClass('show');
      $(this).text($('#bkCsPanel').hasClass('show') ? '收起客服信息' : '在线客服');
    });
  }

  /* ---------- 首页轮播里的快速预订条 ---------- */
  var $quickGo = $('#bkQuickGo');
  if ($quickGo.length) {
    $quickGo.on('click', function (e) {
      e.preventDefault();
      var vin = normDate($('#datepicker3 input').val()),
          vout = normDate($('#datepicker4 input').val()),
          num = $('.booking-section-1 select').val() || 1,
          url = 'booking.html?num=' + encodeURIComponent(num);

      if (vin) url += '&in=' + vin;
      if (vout) url += '&out=' + vout;
      window.location.href = url;
    });
  }

  /* ---------- 启动 ---------- */
  if (hasForm) {
    calc();
    renderOrders();
    if (q.item) { $item.trigger('change'); }
  }
})(jQuery);

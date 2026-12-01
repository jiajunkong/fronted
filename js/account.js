/* ==========================================================
   account.js —— 「我的」页面：登录逻辑 + 预订记录
   数据策略：优先调后端接口按手机号查订单，后端不在时读 localStorage
   依赖：jQuery
   ========================================================== */
(function ($) {
  'use strict';

  var API_BASE = 'https://hotel-backend-vfso.onrender.com/api/bookings';
  var USER_KEY = 'max_user';
  var ORDER_KEY = 'max_booking_orders';

  /* ---------- 存取 ---------- */
  function loadUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveUser(u) {
    try { localStorage.setItem(USER_KEY, JSON.stringify(u)); } catch (e) {}
  }
  function clearUser() {
    try { localStorage.removeItem(USER_KEY); } catch (e) {}
  }
  function loadLocalOrders() {
    try {
      var list = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]');
      return $.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** 查询订单：手机号可用时走接口，接口不通就用本地 */
  function fetchOrders(account) {
    return new Promise(function (resolve) {
      var isPhone = /^1[3-9]\d{9}$/.test(account || '');
      var url = API_BASE + (isPhone ? '?phone=' + encodeURIComponent(account) : '');

      $.ajax({ url: url, method: 'GET', dataType: 'json', timeout: 3000 })
        .done(function (list) { resolve(list || []); })
        .fail(function () {
          var local = loadLocalOrders();
          if (isPhone) {
            local = $.grep(local, function (o) { return o.phone === account; });
          }
          resolve(local);
        });
    });
  }

  /* ---------- 界面 ---------- */
  function setMember(name, level, points) {
    $('#mcName').text(name);
    $('#mcLevel').text(level);
    $('#mcPoints').text(points);
  }

  function showLoggedIn(user) {
    $('#loginForm').hide();
    $('#loggedInBox').remove();

    var $box = $('<div id="loggedInBox" style="margin-top:10px;"></div>');
    $box.append($('<p style="margin-bottom:14px;color:#666;">欢迎回来，<strong>' + esc(user.name) + '</strong></p>'));
    $box.append($('<p style="margin-bottom:14px;color:#999;font-size:13px;">已登录账号：' + esc(user.account) + '</p>'));
    $('<button type="button" class="nav-btn" style="background:#fff;color:#31cec3;border:1px solid #31cec3;">退出登录</button>')
      .on('click', function () {
        clearUser();
        $('#loggedInBox').remove();
        $('#loginForm').show();
        $('#loginForm')[0].reset();
        setMember('未登录', '访客', '0');
        $('#myBookingsWrap').hide();
        $('#alert-msg').removeClass('alert-success').text('');
      })
      .appendTo($box);

    $box.insertAfter('#loginForm');
  }

  function renderOrders(user) {
    var $body = $('#myBookingsBody');
    if (!$body.length) return;

    fetchOrders(user.account).then(function (list) {
      $body.empty();

      if (!list.length) {
        $('#myBookingsEmpty').show();
        $('#myBookingsTable').hide();
        $('#myBookingsWrap').show();
        return;
      }

      $('#myBookingsEmpty').hide();
      $('#myBookingsTable').show();

      $.each(list, function (i, o) {
        var dateText = o.checkin ? (o.checkin + (o.checkout ? ' → ' + o.checkout : '')) : '—',
            qtyText = o.unit === '晚' ? (o.qty + ' 间 / ' + (o.nights || 1) + ' 晚') : (o.qty + ' 份'),
            $tr = $('<tr>');

        $tr.append($('<td>').text(o.no));
        $tr.append($('<td>').text(o.item));
        $tr.append($('<td>').text(dateText));
        $tr.append($('<td>').text(qtyText));
        $tr.append($('<td>').text(money(o.total)));
        $tr.append($('<td>').html('<span class="bk-tag">' + esc(o.status) + '</span>'));
        $body.append($tr);
      });

      $('#myBookingsWrap').show();
    });
  }

  /* ---------- 登录 ---------- */
  $('#loginForm').on('submit', function (e) {
    e.preventDefault();

    var account = $.trim($('#login_name').val());
    var password = $('#login_password').val();
    var $msg = $('#alert-msg');

    if (!account) {
      $msg.text('请输入用户名或手机号').css('color', '#e05b5b');
      return;
    }
    if (!password || password.length < 6) {
      $msg.text('密码至少 6 位').css('color', '#e05b5b');
      return;
    }

    var user = {
      account: account,
      name: /^1[3-9]\d{9}$/.test(account) ? ('会员' + account.slice(-4)) : account,
      loginAt: new Date().toISOString()
    };

    saveUser(user);
    $msg.text('登录成功').css('color', '#31cec3');
    setMember(user.name, '金卡会员', '1200');
    showLoggedIn(user);
    renderOrders(user);
  });

  /* ---------- 启动 ---------- */
  var saved = loadUser();
  if (saved) {
    setMember(saved.name, '金卡会员', '1200');
    showLoggedIn(saved);
    renderOrders(saved);
  } else {
    setMember('未登录', '访客', '0');
    $('#myBookingsWrap').hide();
  }
})(jQuery);

/* ==========================================================
   member.js —— 「我的」页面：登录 / 注册 / 我的订单
   依赖：jquery、auth.js
   ========================================================== */
(function ($) {
  'use strict';

  var A = window.HotelAuth;

  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function setMsg($el, text, ok) {
    $el.text(text || '').css('color', ok ? '#31cec3' : '#e05b5b');
  }

  /* ---------- 登录态渲染 ---------- */
  function renderProfile() {
    var u = A.user();
    if (u) {
      $('#mcName').text(u.nickname || u.username);
      $('#mcLevel').text(u.role === 'ADMIN' ? '管理员' : '金卡会员');
      $('#mcPoints').text(u.points != null ? u.points : 0);
      $('#mcPhone').text(u.phone || '—');
      $('#guestHint').hide();
      $('#logoutBox').show();

      // 已登录：隐藏登录/注册，显示快捷入口
      $('.auth-tabs').hide();
      $('#loginForm').hide();
      $('#registerForm').hide();
      $('#quickPanel').show();
      $('#quickAdmin').toggle(A.isAdmin());

      loadOrders();
    } else {
      $('#mcName').text('未登录');
      $('#mcLevel').text('访客');
      $('#mcPoints').text('0');
      $('#mcPhone').text('—');
      $('#guestHint').show();
      $('#logoutBox').hide();

      $('.auth-tabs').show();
      $('#loginForm').show();
      $('#registerForm').hide();
      $('#quickPanel').hide();

      $('#myBookingsWrap').hide();
    }
  }

  /* ---------- 我的订单 ---------- */
  function loadOrders() {
    if (!A.user()) return;

    A.get('/bookings/mine').then(function (list) {
      var $body = $('#myBookingsBody').empty();
      $('#myBookingsWrap').show();

      if (!list || !list.length) {
        $('#myBookingsTable').hide();
        $('#myBookingsEmpty').show();
        return;
      }

      $('#myBookingsEmpty').hide();
      $('#myBookingsTable').show();

      list.forEach(function (o) {
        var dateText = o.checkin ? (o.checkin + (o.checkout ? ' → ' + o.checkout : '')) : '—';
        var qtyText = o.unit === '晚' ? (o.qty + ' 间 / ' + (o.nights || 1) + ' 晚') : (o.qty + ' 份');
        var $tr = $('<tr>');
        $tr.append($('<td>').text(o.no));
        $tr.append($('<td>').text(o.item));
        $tr.append($('<td>').text(dateText));
        $tr.append($('<td>').text(qtyText));
        $tr.append($('<td>').text(money(o.total)));
        $tr.append($('<td>').html('<span class="bk-tag">' + esc(o.status) + '</span>'));

        var $op = $('<td>');
        if (o.status === '待确认' || o.status === '已确认') {
          $('<button type="button" class="bk-cancel">取消</button>')
            .on('click', function () {
              if (!window.confirm('确定取消订单 ' + o.no + ' 吗？')) return;
              A.post('/bookings/' + encodeURIComponent(o.no) + '/cancel', {}).then(function () {
                loadOrders();
              });
            })
            .appendTo($op);
        } else {
          $op.text('—');
        }
        $tr.append($op);
        $body.append($tr);
      });
    }).catch(function (err) {
      $('#myBookingsWrap').show();
      $('#myBookingsTable').hide();
      $('#myBookingsEmpty').show().text(err.message || '订单加载失败');
    });
  }

  /* ---------- tab 切换 ---------- */
  $('.auth-tab').on('click', function () {
    var tab = $(this).data('tab');
    $('.auth-tab').removeClass('active');
    $(this).addClass('active');
    $('#loginForm').toggle(tab === 'login');
    $('#registerForm').toggle(tab === 'register');
  });

  /* ---------- 登录 ---------- */
  $('#loginForm').on('submit', function (e) {
    e.preventDefault();
    var u = $.trim($('#loginUsername').val());
    var p = $('#loginPassword').val();
    var $msg = $('#loginMsg');

    if (!u || !p) { setMsg($msg, '请输入用户名和密码', false); return; }

    var $btn = $(this).find('button[type=submit]').prop('disabled', true).text('登录中…');
    A.login(u, p).then(function (res) {
      $btn.prop('disabled', false).text('登录');
      setMsg($msg, res.message || '登录成功', true);
      A.renderNavUser();
      renderProfile();
      redirectBack();
    }).catch(function (err) {
      $btn.prop('disabled', false).text('登录');
      setMsg($msg, err.message, false);
    });
  });

  /* ---------- 注册 ---------- */
  $('#registerForm').on('submit', function (e) {
    e.preventDefault();
    var u = $.trim($('#regUsername').val());
    var n = $.trim($('#regNickname').val());
    var ph = $.trim($('#regPhone').val());
    var p = $('#regPassword').val();
    var $msg = $('#registerMsg');

    if (!u) { setMsg($msg, '请输入用户名', false); return; }
    if (!p || p.length < 6) { setMsg($msg, '密码至少 6 位', false); return; }

    var $btn = $(this).find('button[type=submit]').prop('disabled', true).text('提交中…');
    A.register(u, p, n, ph).then(function (res) {
      $btn.prop('disabled', false).text('注册并登录');
      setMsg($msg, res.message || '注册成功', true);
      A.renderNavUser();
      renderProfile();
      redirectBack();
    }).catch(function (err) {
      $btn.prop('disabled', false).text('注册并登录');
      setMsg($msg, err.message, false);
    });
  });

  /* ---------- 退出 ---------- */
  $('#btnLogout').on('click', function () {
    A.logout().then(function () { window.location.reload(); });
  });

  /** 登录前如果是从别的页面跳来的（?redirect=xxx），登录后跳回去 */
  function redirectBack() {
    var m = /[?&]redirect=([^&]+)/.exec(window.location.search);
    if (!m) return false;
    var target = decodeURIComponent(m[1]);
    if (!target || target.indexOf('http') === 0) return false;
    setTimeout(function () { window.location.href = target; }, 400);
    return true;
  }

  /* ---------- 启动 ---------- */
  A.renderNavUser();
  renderProfile();
})(jQuery);

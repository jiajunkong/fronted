/* ==========================================================
   admin.js —— 后台管理：统计 / 订单 / 房型
   依赖：jquery、auth.js
   ========================================================== */
(function ($) {
  'use strict';

  var A = window.HotelAuth;
  var STATUSES = ['待确认', '已确认', '已入住', '已完成', '已取消'];
  var allBookings = [];
  var allRooms = [];
  var allDishes = [];
  var allActivities = [];

  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pill(status) {
    var cls = status === '已取消' ? ' cancel' : (status === '已完成' ? ' done' : '');
    return '<span class="status-pill' + cls + '">' + esc(status) + '</span>';
  }

  /* ---------- 登录 ---------- */
  function showLogin() {
    $('#adminLogin').show();
    $('#adminMain').hide();
  }

  function showMain() {
    var u = A.user();
    $('#adminWho').text('当前管理员：' + (u.nickname || u.username));
    $('#adminLogin').hide();
    $('#adminMain').show();
    loadAll();
  }

  $('#adminLoginForm').on('submit', function (e) {
    e.preventDefault();
    var u = $.trim($('#adminUsername').val());
    var p = $('#adminPassword').val();
    var $msg = $('#adminLoginMsg');

    if (!u || !p) { $msg.text('请输入账号和密码').css('color', '#e05b5b'); return; }

    A.login(u, p).then(function () {
      if (!A.isAdmin()) {
        A.logout();
        $msg.text('该账号不是管理员，无法进入后台').css('color', '#e05b5b');
        return;
      }
      $msg.text('');
      showMain();
    }).catch(function (err) {
      $msg.text(err.message).css('color', '#e05b5b');
    });
  });

  $('#btnAdminLogout').on('click', function () {
    A.logout().then(function () { window.location.reload(); });
  });

  /* ---------- 统计 ---------- */
  function loadStats() {
    A.get('/admin/stats').then(function (s) {
      var cards = [
        ['订单总数', s.orders],
        ['待确认', s.pending],
        ['有效营业额', money(s.revenue)],
        ['注册用户', s.users],
        ['房型数量', s.rooms]
      ];
      var html = cards.map(function (c) {
        return '<div class="stat-box"><div class="stat-label">' + c[0] + '</div><div class="stat-value">' + c[1] + '</div></div>';
      }).join('');
      $('#statGrid').html(html);
    });
  }

  /* ---------- 订单 ---------- */
  function renderBookings() {
    var kw = $.trim($('#searchText').val()).toLowerCase();
    var st = $('#statusFilter').val();

    var list = allBookings.filter(function (o) {
      if (st && o.status !== st) return false;
      if (!kw) return true;
      return (o.no + ' ' + o.name + ' ' + o.phone + ' ' + o.item).toLowerCase().indexOf(kw) >= 0;
    });

    var $body = $('#bookingBody').empty();

    if (!list.length) {
      $('#bookingTable').hide();
      $('#bookingEmpty').show();
      return;
    }
    $('#bookingEmpty').hide();
    $('#bookingTable').show();

    list.forEach(function (o) {
      var dateText = o.checkin ? (o.checkin + (o.checkout ? ' → ' + o.checkout : '')) : '—';
      var qtyText = o.unit === '晚' ? (o.qty + ' 间 / ' + (o.nights || 1) + ' 晚') : (o.qty + ' 份');

      var $tr = $('<tr>');
      $tr.append($('<td>').text(o.no));
      $tr.append($('<td>').text(o.item));
      $tr.append($('<td>').text(dateText));
      $tr.append($('<td>').text(qtyText));
      $tr.append($('<td>').text(money(o.total)));
      $tr.append($('<td>').text(o.name));
      $tr.append($('<td>').text(o.phone));
      $tr.append($('<td>').html(pill(o.status)));

      var $op = $('<td>');
      var $sel = $('<select class="admin-select"></select>');
      STATUSES.forEach(function (s) {
        $sel.append($('<option>').val(s).text(s).prop('selected', s === o.status));
      });
      $sel.on('change', function () {
        var v = $(this).val();
        A.post('/admin/bookings/' + encodeURIComponent(o.no) + '/status', { status: v })
          .then(function (res) {
            if (res && res.message) window.alert(res.message);
            loadAll();
          })
          .catch(function (err) { window.alert(err.message); });
      });
      $op.append($sel);
      $tr.append($op);
      $body.append($tr);
    });
  }

  /* ---------- 房型 ---------- */
  function renderRooms() {
    var $body = $('#roomBody').empty();

    allRooms.forEach(function (r) {
      var $tr = $('<tr>');
      $tr.append($('<td>').text(r.id));
      $tr.append($('<td>').text(r.name));
      $tr.append($('<td>').text(money(r.price)));
      $tr.append($('<td>').text(r.area ? r.area + '㎡' : '—'));
      $tr.append($('<td>').text(r.bed || '—'));
      $tr.append($('<td>').text(r.capacity || '—'));
      $tr.append($('<td>').text(r.status === 1 ? '上架' : '下架'));

      var $op = $('<td>');
      $('<button type="button" class="mini-btn">编辑</button>')
        .on('click', function () { openRoomModal(r); }).appendTo($op);
      $('<button type="button" class="mini-btn danger">删除</button>')
        .on('click', function () {
          if (!window.confirm('确定删除房型「' + r.name + '」吗？')) return;
          A.del('/admin/rooms/' + r.id).then(function () { loadAll(); });
        }).appendTo($op);

      $tr.append($op);
      $body.append($tr);
    });
  }

  function openRoomModal(r) {
    var isEdit = !!(r && r.id);
    $('#roomModalTitle').text(isEdit ? '编辑房型' : '新增房型');
    $('#roomId').val(isEdit ? r.id : '');
    $('#roomName').val(isEdit ? r.name : '');
    $('#roomPrice').val(isEdit ? r.price : '');
    $('#roomArea').val(isEdit ? r.area : '');
    $('#roomBed').val(isEdit ? r.bed : '');
    $('#roomCapacity').val(isEdit ? r.capacity : '');
    $('#roomDesc').val(isEdit ? r.description : '');
    $('#roomImage').val(isEdit ? r.image : 'images/offer-1.jpg');
    $('#roomTags').val(isEdit ? r.tags : '');
    $('#roomStatus').val(isEdit ? String(r.status) : '1');
    $('#roomMsg').text('');
    $('#roomModal').addClass('show');
  }

  function closeRoomModal() {
    $('#roomModal').removeClass('show');
  }

  $('#btnAddRoom').on('click', function () { openRoomModal(null); });
  $('#btnCancelRoom').on('click', closeRoomModal);
  $('#roomModal').on('click', function (e) {
    if (e.target === this) closeRoomModal();
  });

  $('#roomForm').on('submit', function (e) {
    e.preventDefault();
    var payload = {
      id: $('#roomId').val() ? Number($('#roomId').val()) : null,
      name: $.trim($('#roomName').val()),
      price: Number($('#roomPrice').val()),
      area: $('#roomArea').val() ? Number($('#roomArea').val()) : null,
      bed: $.trim($('#roomBed').val()),
      capacity: $('#roomCapacity').val() ? Number($('#roomCapacity').val()) : null,
      description: $.trim($('#roomDesc').val()),
      image: $.trim($('#roomImage').val()) || 'images/offer-1.jpg',
      tags: $.trim($('#roomTags').val()),
      status: Number($('#roomStatus').val()),
      sort: 99
    };

    if (!payload.name) { $('#roomMsg').text('请填写房型名称').css('color', '#e05b5b'); return; }
    if (!payload.price || payload.price <= 0) { $('#roomMsg').text('价格必须大于 0').css('color', '#e05b5b'); return; }

    var $btn = $('#btnSaveRoom').prop('disabled', true).text('保存中…');
    A.post('/admin/rooms', payload).then(function () {
      $btn.prop('disabled', false).text('保存');
      closeRoomModal();
      loadAll();
    }).catch(function (err) {
      $btn.prop('disabled', false).text('保存');
      $('#roomMsg').text(err.message).css('color', '#e05b5b');
    });
  });

  /* ---------- 餐饮管理 ---------- */
  function renderDishes() {
    var $body = $('#dishBody').empty();

    allDishes.forEach(function (d) {
      var $tr = $('<tr>');
      $tr.append($('<td>').text(d.id));
      $tr.append($('<td>').text(d.name));
      $tr.append($('<td>').text(money(d.price)));
      $tr.append($('<td>').text(d.category || '—'));
      $tr.append($('<td>').text(d.status === 1 ? '上架' : '下架'));

      var $op = $('<td>');
      $('<button type="button" class="mini-btn">编辑</button>')
        .on('click', function () { openDishModal(d); }).appendTo($op);
      $('<button type="button" class="mini-btn danger">删除</button>')
        .on('click', function () {
          if (!window.confirm('确定删除菜品「' + d.name + '」吗？')) return;
          A.del('/admin/dishes/' + d.id).then(function () { loadAll(); });
        }).appendTo($op);

      $tr.append($op);
      $body.append($tr);
    });
  }

  function openDishModal(d) {
    var isEdit = !!(d && d.id);
    $('#dishModalTitle').text(isEdit ? '编辑菜品' : '新增菜品');
    $('#dishId').val(isEdit ? d.id : '');
    $('#dishName').val(isEdit ? d.name : '');
    $('#dishPrice').val(isEdit ? d.price : '');
    $('#dishCategory').val(isEdit ? d.category : '');
    $('#dishDesc').val(isEdit ? d.description : '');
    $('#dishImage').val(isEdit ? d.image : 'images/offer-1.jpg');
    $('#dishStatus').val(isEdit ? String(d.status) : '1');
    $('#dishMsg').text('');
    $('#dishModal').addClass('show');
  }

  $('#btnAddDish').on('click', function () { openDishModal(null); });
  $('#btnCancelDish').on('click', function () { $('#dishModal').removeClass('show'); });
  $('#dishModal').on('click', function (e) { if (e.target === this) $('#dishModal').removeClass('show'); });

  $('#dishForm').on('submit', function (e) {
    e.preventDefault();
    var payload = {
      id: $('#dishId').val() ? Number($('#dishId').val()) : null,
      name: $.trim($('#dishName').val()),
      price: Number($('#dishPrice').val()),
      category: $.trim($('#dishCategory').val()),
      description: $.trim($('#dishDesc').val()),
      image: $.trim($('#dishImage').val()) || 'images/offer-1.jpg',
      status: Number($('#dishStatus').val()),
      sort: 99
    };

    if (!payload.name) { $('#dishMsg').text('请填写菜品名称').css('color', '#e05b5b'); return; }
    if (!payload.price || payload.price <= 0) { $('#dishMsg').text('价格必须大于 0').css('color', '#e05b5b'); return; }

    var $btn = $('#btnSaveDish').prop('disabled', true).text('保存中…');
    A.post('/admin/dishes', payload).then(function () {
      $btn.prop('disabled', false).text('保存');
      $('#dishModal').removeClass('show');
      loadAll();
    }).catch(function (err) {
      $btn.prop('disabled', false).text('保存');
      $('#dishMsg').text(err.message).css('color', '#e05b5b');
    });
  });

  /* ---------- 娱乐管理 ---------- */
  function renderActivities() {
    var $body = $('#activityBody').empty();

    allActivities.forEach(function (a) {
      var $tr = $('<tr>');
      $tr.append($('<td>').text(a.id));
      $tr.append($('<td>').text(a.title));
      $tr.append($('<td>').text(a.timeText || '—'));
      $tr.append($('<td>').text(a.status === 1 ? '上架' : '下架'));

      var $op = $('<td>');
      $('<button type="button" class="mini-btn">编辑</button>')
        .on('click', function () { openActivityModal(a); }).appendTo($op);
      $('<button type="button" class="mini-btn danger">删除</button>')
        .on('click', function () {
          if (!window.confirm('确定删除活动「' + a.title + '」吗？')) return;
          A.del('/admin/activities/' + a.id).then(function () { loadAll(); });
        }).appendTo($op);

      $tr.append($op);
      $body.append($tr);
    });
  }

  function openActivityModal(a) {
    var isEdit = !!(a && a.id);
    $('#activityModalTitle').text(isEdit ? '编辑活动' : '新增活动');
    $('#activityId').val(isEdit ? a.id : '');
    $('#activityTitle').val(isEdit ? a.title : '');
    $('#activityTime').val(isEdit ? a.timeText : '');
    $('#activityDesc').val(isEdit ? a.description : '');
    $('#activityImage').val(isEdit ? a.image : 'images/service-1.jpg');
    $('#activityStatus').val(isEdit ? String(a.status) : '1');
    $('#activityMsg').text('');
    $('#activityModal').addClass('show');
  }

  $('#btnAddActivity').on('click', function () { openActivityModal(null); });
  $('#btnCancelActivity').on('click', function () { $('#activityModal').removeClass('show'); });
  $('#activityModal').on('click', function (e) { if (e.target === this) $('#activityModal').removeClass('show'); });

  $('#activityForm').on('submit', function (e) {
    e.preventDefault();
    var payload = {
      id: $('#activityId').val() ? Number($('#activityId').val()) : null,
      title: $.trim($('#activityTitle').val()),
      timeText: $.trim($('#activityTime').val()),
      description: $.trim($('#activityDesc').val()),
      image: $.trim($('#activityImage').val()) || 'images/service-1.jpg',
      status: Number($('#activityStatus').val()),
      sort: 99
    };

    if (!payload.title) { $('#activityMsg').text('请填写活动名称').css('color', '#e05b5b'); return; }

    var $btn = $('#btnSaveActivity').prop('disabled', true).text('保存中…');
    A.post('/admin/activities', payload).then(function () {
      $btn.prop('disabled', false).text('保存');
      $('#activityModal').removeClass('show');
      loadAll();
    }).catch(function (err) {
      $btn.prop('disabled', false).text('保存');
      $('#activityMsg').text(err.message).css('color', '#e05b5b');
    });
  });

  /* ---------- 汇总加载 ---------- */
  function loadAll() {
    A.get('/admin/stats').then(function (s) {
      var cards = [
        ['订单总数', s.orders],
        ['待确认', s.pending],
        ['有效营业额', money(s.revenue)],
        ['注册用户', s.users],
        ['房型数量', s.rooms]
      ];
      $('#statGrid').html(cards.map(function (c) {
        return '<div class="stat-box"><div class="stat-label">' + c[0] + '</div><div class="stat-value">' + c[1] + '</div></div>';
      }).join(''));
    });

    A.get('/admin/bookings').then(function (list) {
      allBookings = list || [];
      renderBookings();
    });

    A.get('/admin/rooms').then(function (list) {
      allRooms = list || [];
      renderRooms();
    });

    A.get('/admin/dishes').then(function (list) {
      allDishes = list || [];
      renderDishes();
    });

    A.get('/admin/activities').then(function (list) {
      allActivities = list || [];
      renderActivities();
    });
  }

  $('#statusFilter, #searchText').on('change keyup', renderBookings);
  $('#btnRefresh').on('click', loadAll);

  /* ---------- 启动 ---------- */
  if (A.isAdmin()) {
    showMain();
  } else {
    showLogin();
  }
})(jQuery);

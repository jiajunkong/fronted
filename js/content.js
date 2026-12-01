/* ==========================================================
   content.js —— 从后端拉取房型 / 菜品 / 活动并渲染
   页面里只要有一个空容器（#roomList / #dishList / #activityList）就会自动渲染
   卡片样式全部由 css/hotel-api.css 的 .api-* 控制，不依赖模板的 .offer-box
   ========================================================== */
(function ($) {
  'use strict';

  var API = 'https://hotel-backend-vfso.onrender.com/api';

  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function tagsHtml(tags) {
    var list = (tags || '').split(',').filter(function (t) { return t.trim(); });
    if (!list.length) return '';
    return '<div class="api-tags">' + list.map(function (t) {
      return '<span class="api-tag">' + esc(t.trim()) + '</span>';
    }).join('') + '</div>';
  }

  function bookUrl(name) {
    return 'booking.html?item=' + encodeURIComponent(name);
  }

  /** 房型 / 菜品卡片：图片和按钮都能点进预订页 */
  function itemCard(o, priceLabel) {
    return '' +
      '<div class="col-md-4 col-sm-6 col-xs-12 api-card">' +
        '<div class="api-box">' +
          '<a class="api-img-link" href="' + bookUrl(o.name) + '" title="点击预订">' +
            '<img class="api-img" src="' + esc(o.image || 'images/offer-1.jpg') + '" alt="' + esc(o.name) + '">' +
          '</a>' +
          '<div class="api-body">' +
            '<h5 class="api-title">' + esc(o.name) + '</h5>' +
            '<p class="api-desc">' + esc(o.description || '') + '</p>' +
            tagsHtml(o.tags) +
            '<div class="api-foot">' +
              '<span class="api-price">' + priceLabel + ' ' + money(o.price) + ' 起</span>' +
              '<a class="api-btn" href="' + bookUrl(o.name) + '">立即预订</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /** 娱乐活动卡片：图片可点，底部带价格与预订按钮 */
  function activityCard(a, price) {
    var foot;
    if (price) {
      foot = '<span class="api-price">' + money(price.price) + ' / ' + esc(price.unit) + ' 起</span>' +
             '<a class="api-btn" href="' + bookUrl(a.title) + '">立即预订</a>';
    } else {
      foot = '<span class="api-time">' + esc(a.timeText || '') + '</span>';
    }

    return '' +
      '<div class="col-md-4 col-sm-6 col-xs-12 api-card">' +
        '<div class="api-box">' +
          '<a class="api-img-link" href="' + bookUrl(a.title) + '" title="点击预订">' +
            '<img class="api-img" src="' + esc(a.image || 'images/service-1.jpg') + '" alt="' + esc(a.title) + '">' +
          '</a>' +
          '<div class="api-body">' +
            '<h5 class="api-title">' + esc(a.title) + '</h5>' +
            '<p class="api-desc">' + esc(a.description || '') + '</p>' +
            '<p class="api-time">' + esc(a.timeText || '') + '</p>' +
            '<div class="api-foot">' + foot + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function fill($el, list, renderer, emptyText) {
    $el.empty();
    if (!list || !list.length) {
      $el.append('<div class="col-xs-12 api-empty">' + emptyText + '</div>');
      return;
    }
    list.forEach(function (item) { $el.append(renderer(item)); });
  }

  function load($el, path, renderer, emptyText) {
    $.getJSON(API + path)
      .done(function (list) { fill($el, list, renderer, emptyText); })
      .fail(function () {
        fill($el, [], renderer, '后端服务未启动，内容加载失败（请先运行 hotel-server）');
      });
  }

  $(function () {
    if (window.HotelAuth) window.HotelAuth.renderNavUser();

    var $rooms = $('#roomList');
    if ($rooms.length) {
      load($rooms, '/rooms', function (r) { return itemCard(r, '每晚'); }, '暂时没有可预订的房型');
    }

    var $dishes = $('#dishList');
    if ($dishes.length) {
      load($dishes, '/dishes', function (d) { return itemCard(d, '每位'); }, '暂时没有可预订的餐饮');
    }

    var $acts = $('#activityList');
    if ($acts.length) {
      // 活动本身没有价格字段，价格来自价目表接口
      $.when($.getJSON(API + '/activities'), $.getJSON(API + '/bookings/items'))
        .done(function (actsRes, itemsRes) {
          var priceMap = {};
          (itemsRes[0] || []).forEach(function (i) { priceMap[i.item] = i; });
          fill($acts, actsRes[0] || [], function (a) {
            return activityCard(a, priceMap[a.title]);
          }, '暂时没有活动');
        })
        .fail(function () {
          fill($acts, [], activityCard, '后端服务未启动，活动加载失败（请先运行 hotel-server）');
        });
    }
  });
})(jQuery);

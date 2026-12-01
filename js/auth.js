/* ==========================================================
   auth.js —— 全站共用的登录态与接口封装
   页面按顺序引入：jquery → auth.js → 其他业务 js
   ========================================================== */
(function (window, $) {
  'use strict';

  var API = 'https://hotel-backend-vfso.onrender.com/api';
  var TOKEN_KEY = 'max_token';
  var USER_KEY = 'max_user';

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }

  function user() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { return null; }
  }

  function save(t, u) {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY);
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u)); else localStorage.removeItem(USER_KEY);
    } catch (e) {}
  }

  function clear() {
    save(null, null);
  }

  function isAdmin() {
    var u = user();
    return !!(u && u.role === 'ADMIN');
  }

  /** 统一请求：自动带 token，失败抛 {message, status} */
  function request(method, path, data) {
    return new Promise(function (resolve, reject) {
      var opt = {
        url: API + path,
        method: method,
        dataType: 'json',
        timeout: 6000,
        headers: {}
      };
      var t = token();
      if (t) opt.headers['Authorization'] = 'Bearer ' + t;

      if (data !== undefined && data !== null) {
        opt.contentType = 'application/json; charset=utf-8';
        opt.data = JSON.stringify(data);
      }

      $.ajax(opt)
        .done(function (res) { resolve(res); })
        .fail(function (xhr) {
          var msg = '网络异常，请确认后端服务已启动（http://localhost:8080）';
          if (xhr.responseJSON && xhr.responseJSON.message) msg = xhr.responseJSON.message;
          reject({ message: msg, status: xhr.status });
        });
    });
  }

  function login(username, password) {
    return request('POST', '/auth/login', { username: username, password: password })
      .then(function (res) {
        save(res.token, res.user);
        return res;
      });
  }

  function register(username, password, nickname, phone) {
    return request('POST', '/auth/register', {
      username: username, password: password, nickname: nickname, phone: phone
    }).then(function (res) {
      save(res.token, res.user);
      return res;
    });
  }

  function logout() {
    return request('POST', '/auth/logout', {}).then(function (res) {
      clear();
      return res;
    }).catch(function () {
      clear();
    });
  }

  /** 在页头导航右侧渲染登录状态 */
  function renderNavUser() {
    var $nav = $('.nav-container');
    if (!$nav.length || $nav.find('.nav-user').length) return;

    var u = user();
    var $box = $('<div class="nav-user"></div>');
    if (u) {
      $box.append($('<span class="nav-user-name"></span>').text('你好，' + (u.nickname || u.username)));
      if (isAdmin()) {
        $box.append($('<a class="nav-user-link"></a>').attr('href', 'admin.html').text('后台管理'));
      }
      $box.append($('<a class="nav-user-link" href="#" id="navLogout">退出</a>'));
      $box.on('click', '#navLogout', function (e) {
        e.preventDefault();
        logout().then(function () { window.location.reload(); });
      });
    } else {
      $box.append($('<a class="nav-user-link" href="my.html">登录 / 注册</a>'));
    }
    $nav.append($box);
  }

  window.HotelAuth = {
    API: API,
    token: token,
    user: user,
    save: save,
    clear: clear,
    isAdmin: isAdmin,
    request: request,
    login: login,
    register: register,
    logout: logout,
    renderNavUser: renderNavUser,
    get: function (p) { return request('GET', p); },
    post: function (p, d) { return request('POST', p, d); },
    del: function (p) { return request('DELETE', p); }
  };
})(window, jQuery);

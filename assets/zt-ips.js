/*
 * IP 归属地 / 运营商查询 —— 纯静态页面，无第三方依赖
 *
 * 归属地：Loyalsoldier/geoip 的 GeoLite2-Country.mmdb，经 cdn.jsdelivr.net 分发，
 *        在浏览器内直接解码 mmdb 二进制，不依赖任何后端。
 * 运营商：ipwho.is（主）/ api.ip.sb（备）；本机 IP 额外用 myip.ipip.net 取中文省市与运营商。
 */
(function () {
  'use strict';

  var MMDB_URL = 'https://cdn.jsdelivr.net/gh/Loyalsoldier/geoip@release/GeoLite2-Country.mmdb';
  var $ = function (id) { return document.getElementById(id); };

  /* ================= IP 解析 ================= */
  function octetsToBits(o) {
    var bits = [];
    o.forEach(function (n) { for (var i = 7; i >= 0; i--) bits.push((n >> i) & 1); });
    return bits;
  }

  function parseIp(str) {
    str = String(str || '').trim().replace(/^\[|\]$/g, '');
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(str)) {
      var o = str.split('.').map(Number);
      if (o.some(function (n) { return n > 255; })) return null;
      return { version: 4, bits: octetsToBits(o) };
    }
    if (str.indexOf(':') < 0) return null;

    var v4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(str);
    if (v4) {                                   // 末尾内嵌 IPv4，如 ::ffff:1.2.3.4
      var q = v4[1].split('.').map(Number);
      if (q.some(function (n) { return n > 255; })) return null;
      str = str.slice(0, -v4[1].length) +
        ((q[0] << 8 | q[1]).toString(16)) + ':' + ((q[2] << 8 | q[3]).toString(16));
    }

    var parts = str.split('::');
    if (parts.length > 2) return null;
    var head = parts[0] ? parts[0].split(':') : [];
    var tail = parts.length === 2 ? (parts[1] ? parts[1].split(':') : []) : [];
    var fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
    if (fill < 0) return null;
    var groups = head.concat(new Array(fill).fill('0'), tail);
    if (groups.length !== 8) return null;

    var nums = [];
    for (var i = 0; i < groups.length; i++) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(groups[i])) return null;
      nums.push(parseInt(groups[i], 16));
    }
    if (nums.slice(0, 5).every(function (n) { return n === 0; }) && nums[5] === 0xffff) {
      return { version: 4, bits: octetsToBits([nums[6] >> 8, nums[6] & 255, nums[7] >> 8, nums[7] & 255]) };
    }
    var bits = [];
    nums.forEach(function (n) { for (var k = 15; k >= 0; k--) bits.push((n >> k) & 1); });
    return { version: 6, bits: bits };
  }

  function ipKind(ip) {
    var p = parseIp(ip);
    if (!p) return '';
    var b = p.bits, i;
    if (p.version === 4) {
      var o = [];
      for (i = 0; i < 32; i += 8) { var n = 0; for (var j = 0; j < 8; j++) n = (n << 1) | b[i + j]; o.push(n); }
      if (o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168)) return '内网地址';
      if (o[0] === 127) return '本机回环地址';
      if (o[0] === 169 && o[1] === 254) return '链路本地地址';
      if (o[0] === 100 && o[1] >= 64 && o[1] <= 127) return '运营商级 NAT 地址';
      if (o[0] === 0 || o[0] >= 224) return '保留地址';
      return '';
    }
    var all = function (from, to, v) { for (var x = from; x < to; x++) if (b[x] !== v) return false; return true; };
    if (all(0, 127, 0) && b[127] === 1) return '本机回环地址';
    if (all(0, 6, 1) && b[6] === 0) return '内网地址';                 // fc00::/7
    if (all(0, 7, 1) && b[7] === 0 && b[8] === 1 && b[9] === 0) return '链路本地地址';  // fe80::/10
    return '';
  }

  /* ================= mmdb 解码 ================= */
  function createMmdb(buffer) {
    var u8 = new Uint8Array(buffer);
    var dv = new DataView(buffer);
    var td = new TextDecoder('utf-8');

    var marker = [0xab, 0xcd, 0xef].concat(Array.from(new TextEncoder().encode('MaxMind.com')));
    var metaStart = -1;
    for (var i = u8.length - marker.length; i >= 0; i--) {
      var hit = true;
      for (var j = 0; j < marker.length; j++) if (u8[i + j] !== marker[j]) { hit = false; break; }
      if (hit) { metaStart = i + marker.length; break; }
    }
    if (metaStart < 0) throw new Error('未找到 mmdb 元数据');

    function decode(offset, base) {
      var ctrl = u8[offset++];
      var type = ctrl >> 5;
      if (type === 0) type = u8[offset++] + 7;
      var size = ctrl & 0x1f;

      if (type === 1) {                                   // 指针
        var ss = (ctrl >> 3) & 0x3, hi = ctrl & 0x7, p;
        if (ss === 0) { p = (hi << 8) | u8[offset]; offset += 1; }
        else if (ss === 1) { p = ((hi << 16) | (u8[offset] << 8) | u8[offset + 1]) + 2048; offset += 2; }
        else if (ss === 2) { p = (hi << 24) | (u8[offset] << 16) | (u8[offset + 1] << 8) | u8[offset + 2]; offset += 3; }
        else { p = hi * 4294967296 + (((u8[offset] << 24) | (u8[offset + 1] << 16) | (u8[offset + 2] << 8) | u8[offset + 3]) >>> 0); offset += 4; }
        var r = decode(base + p, base);
        return { value: r.value, offset: offset };
      }

      if (size === 29) size = 29 + u8[offset++];
      else if (size === 30) { size = 285 + ((u8[offset] << 8) | u8[offset + 1]); offset += 2; }
      else if (size === 31) { size = 65821 + ((u8[offset] << 16) | (u8[offset + 1] << 8) | u8[offset + 2]); offset += 3; }

      var k, v, out;
      switch (type) {
        case 2: return { value: td.decode(u8.subarray(offset, offset + size)), offset: offset + size };
        case 3: return { value: dv.getFloat64(offset), offset: offset + 8 };
        case 4: return { value: u8.slice(offset, offset + size), offset: offset + size };
        case 5: case 6: case 9: case 10:
          v = 0;
          for (k = 0; k < size; k++) v = v * 256 + u8[offset + k];
          return { value: v, offset: offset + size };
        case 7:
          out = {};
          for (k = 0; k < size; k++) {
            var key = decode(offset, base); offset = key.offset;
            var val = decode(offset, base); offset = val.offset;
            out[key.value] = val.value;
          }
          return { value: out, offset: offset };
        case 8:
          v = 0;
          for (k = 0; k < size; k++) v = v * 256 + u8[offset + k];
          if (size === 4 && v >= 2147483648) v -= 4294967296;
          return { value: v, offset: offset + size };
        case 11:
          out = [];
          for (k = 0; k < size; k++) { var item = decode(offset, base); offset = item.offset; out.push(item.value); }
          return { value: out, offset: offset };
        case 14: return { value: size !== 0, offset: offset };
        case 15: return { value: dv.getFloat32(offset), offset: offset + 4 };
        default: throw new Error('不支持的 mmdb 类型 ' + type);
      }
    }

    var meta = decode(metaStart, metaStart).value;
    var recordSize = meta.record_size;
    var nodeCount = meta.node_count;
    var nodeSize = recordSize * 2 / 8;
    var dataStart = nodeCount * nodeSize + 16;

    function readRecord(node, idx) {
      var o = node * nodeSize;
      if (recordSize === 24) { o += idx * 3; return (u8[o] << 16) | (u8[o + 1] << 8) | u8[o + 2]; }
      if (recordSize === 32) { o += idx * 4; return ((u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3]) >>> 0; }
      if (recordSize === 28) {
        return idx === 0
          ? (u8[o] << 20) | (u8[o + 1] << 12) | (u8[o + 2] << 4) | (u8[o + 3] >> 4)
          : ((u8[o + 3] & 0x0f) << 24) | (u8[o + 4] << 16) | (u8[o + 5] << 8) | u8[o + 6];
      }
      throw new Error('不支持的 record_size ' + recordSize);
    }

    function lookupBits(bits, start) {
      var node = start;
      for (var i = 0; i < bits.length && node < nodeCount; i++) node = readRecord(node, bits[i]);
      if (node === nodeCount) return null;
      if (node > nodeCount) return decode(dataStart + (node - nodeCount - 16), dataStart).value;
      return null;
    }

    var v4Start;
    function lookup(ip) {
      var p = parseIp(ip);
      if (!p) return null;
      if (p.version === 4 && meta.ip_version === 6) {
        if (v4Start === undefined) {
          var node = 0;
          for (var i = 0; i < 96 && node < nodeCount; i++) node = readRecord(node, 0);
          v4Start = node < nodeCount ? node : -1;
        }
        return v4Start < 0 ? null : lookupBits(p.bits, v4Start);
      }
      return lookupBits(p.bits, 0);
    }

    return {
      lookup: lookup,
      build: meta.build_epoch ? new Date(Number(meta.build_epoch) * 1000) : null
    };
  }

  function loadMmdb(onProgress) {
    return fetch(MMDB_URL, { cache: 'no-cache' }).then(function (res) {   // 每次打开都校验，避免浏览器 7 天缓存导致数据滞后
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var total = Number(res.headers.get('content-length')) || 0;
      if (!res.body || !total) return res.arrayBuffer();
      var reader = res.body.getReader(), chunks = [], loaded = 0;
      return (function pump() {
        return reader.read().then(function (r) {
          if (r.done) {
            var buf = new Uint8Array(loaded), o = 0;
            chunks.forEach(function (c) { buf.set(c, o); o += c.length; });
            return buf.buffer;
          }
          chunks.push(r.value); loaded += r.value.length;
          onProgress(loaded / total);
          return pump();
        });
      })();
    }).then(function (buf) {
      var db = createMmdb(buf);
      db.bytes = buf.byteLength;
      return db;
    });
  }

  /* ================= 外部接口 ================= */
  function getJson(url, headers) {
    return fetch(url, headers ? { headers: headers } : undefined).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function fetchNet(ip) {                              // 运营商 / 省市 / ASN
    return getJson('https://ipwho.is/' + encodeURIComponent(ip)).then(function (j) {
      if (!j || j.success === false) throw new Error('no data');
      var c = j.connection || {};
      return {
        src: 'ipwho.is',
        data: {
          region: j.region, regionCode: j.region_code, city: j.city,
          country: j.country, countryCode: j.country_code,
          isp: c.isp, org: c.org, asn: c.asn, domain: c.domain
        }
      };
    }).catch(function () {
      return getJson('https://api.ip.sb/geoip/' + encodeURIComponent(ip)).then(function (j) {
        if (!j || !j.ip) throw new Error('no data');
        return {
          src: 'api.ip.sb',
          data: {
            region: j.region, regionCode: '', city: j.city,
            country: j.country, countryCode: j.country_code,
            isp: j.isp, org: j.organization || j.asn_organization, asn: j.asn, domain: ''
          }
        };
      });
    }).catch(function () { return null; });
  }

  function fetchIpip() {                               // 本机 IP 的中文省市 + 运营商
    return getJson('https://myip.ipip.net/json').then(function (j) {
      if (!j || j.ret !== 'ok' || !j.data || !j.data.location) throw new Error('no data');
      var l = j.data.location;
      return { ip: j.data.ip, country: l[0], region: l[1], city: l[2], isp: l[4] };
    }).catch(function () { return null; });
  }

  function toArpa(ip) {                                // IP -> 反向解析域名
    var p = parseIp(ip), s = '', i, j, n;
    if (!p) return '';
    if (p.version === 4) {
      var o = [];
      for (i = 0; i < 32; i += 8) { n = 0; for (j = 0; j < 8; j++) n = (n << 1) | p.bits[i + j]; o.push(n); }
      return o.reverse().join('.') + '.in-addr.arpa';
    }
    for (i = 0; i < 128; i += 4) { n = 0; for (j = 0; j < 4; j++) n = (n << 1) | p.bits[i + j]; s = n.toString(16) + '.' + s; }
    return s + 'ip6.arpa';
  }

  function fetchPtr(ip) {                               // PTR 记录（DoH）
    return getJson('https://dns.alidns.com/resolve?name=' + encodeURIComponent(toArpa(ip)) + '&type=PTR',
      { accept: 'application/dns-json' })
      .then(function (j) {
        return ((j && j.Answer) || [])
          .filter(function (a) { return a.type === 12; })
          .map(function (a) { return String(a.data).replace(/\.$/, ''); })
          .filter(Boolean);
      })
      .catch(function () { return null; });
  }

  /* ===== 同 IP 域名：跟随上游免费额度（每访客 IP 每日 20 次、限速 2 次/秒） ===== */
  var REV_LIMIT = 20;                                  // 上游免费额度：reverseiplookup 20 次/天
  var REV_MIN_GAP = 1200;                              // 上游限速 2 req/s，页面侧主动错峰
  var REV_CACHE_TTL = 24 * 3600 * 1000;                // 同一 IP 结果缓存 24 小时，不重复消耗额度
  var REV_KEY = 'ipsources.rev.v1';
  var revMem = null, revLastAt = 0;

  function nextUtcMidnight() {                         // 上游按天计费，重置点取 UTC 0 点
    var d = new Date();
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  }

  function revRead() {
    var s;
    try { s = JSON.parse(localStorage.getItem(REV_KEY)) || {}; } catch (e) { s = revMem || {}; }
    if (!s.cache) s.cache = {};
    if (!s.resetAt || Date.now() >= s.resetAt) {       // 跨天：额度恢复
      s.used = 0; s.blocked = false; s.rateUntil = 0; s.resetAt = nextUtcMidnight();
    }
    if (typeof s.used !== 'number') s.used = 0;
    return s;
  }

  function revWrite(s) {
    revMem = s;
    try { localStorage.setItem(REV_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function revPrune(s) {                               // 清理过期缓存，最多保留 50 个 IP
    var now = Date.now(), k, keys = [];
    for (k in s.cache) {
      if (now - s.cache[k].t > REV_CACHE_TTL) delete s.cache[k]; else keys.push(k);
    }
    if (keys.length > 50) {
      keys.sort(function (a, b) { return s.cache[a].t - s.cache[b].t; })
        .slice(0, keys.length - 50)
        .forEach(function (k2) { delete s.cache[k2]; });
    }
    return s;
  }

  function revUpdate(mut) {                             // 读-改-写，避免并发查询互相覆盖配额状态
    var s = revPrune(revRead());
    mut(s);
    revWrite(s);
    return s;
  }

  function fetchSameIp(ip) {                            // 解析到该 IP 的域名（仅 IPv4）
    var p = parseIp(ip);
    if (!p) return Promise.resolve(null);
    if (p.version !== 4) return Promise.resolve({ v6: true });

    var s = revPrune(revRead()), now = Date.now();
    var hit = s.cache[ip];
    if (hit) return Promise.resolve({ list: hit.list, cached: true });

    if (s.rateUntil && now < s.rateUntil) {             // 刚触发上游限速，冷却中
      return Promise.resolve({ list: [], limited: true, rate: true, resetAt: s.rateUntil });
    }
    if (s.blocked || s.used >= REV_LIMIT) {             // 本地额度已用尽，不再请求上游
      return Promise.resolve({ list: [], limited: true, resetAt: s.resetAt });
    }

    revUpdate(function (x) { x.used += 1; });
    var wait = Math.max(0, revLastAt + REV_MIN_GAP - now);
    revLastAt = now + wait;

    return new Promise(function (ok) { setTimeout(ok, wait); })
      .then(function () { return fetch('https://api.hackertarget.com/reverseiplookup/?q=' + encodeURIComponent(ip)); })
      .then(function (r) {
        if (r.status === 429) throw { rate: true };
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then(function (txt) {
        txt = txt.trim();
        if (/exceeded/i.test(txt)) {                    // 上游返回「API count exceeded」
          var b = revUpdate(function (x) { x.blocked = true; });
          return { list: [], limited: true, resetAt: b.resetAt };
        }
        var list = /^(error|no\s)/i.test(txt) ? [] :    // 错误提示或「No DNS A records found」
          txt.split('\n').map(function (x) { return x.trim(); })
            .filter(function (x) {
              return /^[A-Za-z0-9_*-]+(\.[A-Za-z0-9_*-]+)+$/.test(x) && !/\.arpa$/i.test(x);
            });
        revUpdate(function (x) { x.cache[ip] = { t: Date.now(), list: list }; });
        return { list: list };
      })
      .catch(function (e) {
        var r = revUpdate(function (x) {                // 请求未成功送达上游，退回额度
          x.used = Math.max(0, x.used - 1);
          if (e && e.rate) x.rateUntil = Date.now() + 60000;
        });
        if (e && e.rate) {                               // 触发上游 2 req/s 限速，冷却 60 秒
          return { list: [], limited: true, rate: true, resetAt: r.rateUntil };
        }
        return null;
      });
  }

  function detectSelf() {
    var ipipP = fetchIpip();
    var ip = null;
    return fetch('/cdn-cgi/trace', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('not cf');
      return r.text();
    }).then(function (txt) {
      var m = /^ip=(\S+)\s*$/m.exec(txt);
      if (m && parseIp(m[1])) ip = m[1];
    }).catch(function () {}).then(function () {
      return ipipP;
    }).then(function (ipip) {
      if (!ip && ipip) ip = ipip.ip;
      if (ip) return { ip: ip, ipip: ipip };
      return getJson('https://ipwho.is/').then(function (j) {
        if (!j || !j.ip) throw new Error('no ip');
        return { ip: j.ip, ipip: ipip };
      });
    }).catch(function () { return null; });
  }

  /* ================= 文案映射 ================= */
  var CN_REGION = {
    AH: '安徽', BJ: '北京', CQ: '重庆', FJ: '福建', GD: '广东', GS: '甘肃', GX: '广西', GZ: '贵州',
    HA: '河南', HB: '湖北', HE: '河北', HI: '海南', HK: '香港', HL: '黑龙江', HN: '湖南', JL: '吉林',
    JS: '江苏', JX: '江西', LN: '辽宁', MO: '澳门', NM: '内蒙古', NX: '宁夏', QH: '青海', SC: '四川',
    SD: '山东', SH: '上海', SN: '陕西', SX: '山西', TJ: '天津', TW: '台湾', XJ: '新疆', XZ: '西藏',
    YN: '云南', ZJ: '浙江'
  };

  var CARRIERS = [
    [/china\s*unicom|china169|联通/i, '中国联通'],
    [/china\s*telecom|chinanet|chinatelecom|电信/i, '中国电信'],
    [/china\s*mobile|cmnet|cmcc|移动/i, '中国移动'],
    [/cernet|china\s*education|教育网/i, '中国教育网'],
    [/cstnet|china\s*science|科技网/i, '中国科技网'],
    [/dr\.?peng|鹏博士/i, '鹏博士'],
    [/google/i, 'Google'],
    [/cloudflare/i, 'Cloudflare'],
    [/amazon|aws/i, 'Amazon'],
    [/microsoft|azure/i, 'Microsoft'],
    [/apple/i, 'Apple'],
    [/alibaba|aliyun|阿里/i, '阿里云'],
    [/tencent|腾讯/i, '腾讯云'],
    [/huawei|华为/i, '华为云'],
    [/baidu|百度/i, '百度'],
    [/akamai/i, 'Akamai'],
    [/fastly/i, 'Fastly']
  ];

  function carrierName() {
    var s = Array.prototype.slice.call(arguments).filter(Boolean).join(' ');
    for (var i = 0; i < CARRIERS.length; i++) if (CARRIERS[i][0].test(s)) return CARRIERS[i][1];
    return '';
  }

  function pickName(names) {
    if (!names) return '';
    return names['zh-CN'] || names.zh || names.en || '';
  }

  /* ================= 状态与渲染 ================= */
  var db = null, dbState = 'loading';
  var selfIp = '', selfIpip = null;
  var state = { ip: '', isSelf: true, kind: '', net: null, netSrc: '', ipip: null, rev: null };

  function say(text, isErr) {
    var m = $('msg');
    m.textContent = text;
    m.className = 'hint' + (isErr ? ' err' : '');
  }

  function setDb(text, cls) {
    var el = $('db-status');
    el.textContent = text;
    el.className = 'db' + (cls ? ' ' + cls : '');
  }

  function put(id, v) { $(id).textContent = v || '—'; }

  function render() {
    var s = state, net = s.net, ipip = s.ipip;
    put('ip', s.ip);
    $('mode').textContent = s.isSelf ? '本机 IP' : '查询结果';

    var country = '', continent = '', iso = '';
    if (db && s.ip) {
      var rec = null;
      try { rec = db.lookup(s.ip); } catch (e) { rec = null; }
      if (rec) {
        var c = rec.country || rec.registered_country || rec.represented_country;
        if (c) { country = pickName(c.names); iso = c.iso_code || ''; }
        if (rec.continent) continent = pickName(rec.continent.names);
      }
    }
    if (!country && net) { country = net.country || ''; iso = iso || net.countryCode || ''; }
    if (s.kind && !rec) { country = ''; continent = ''; iso = ''; }

    put('f-country', country);
    put('f-continent', continent);
    put('f-iso', iso);
    put('f-region', ipip ? ipip.region : (net ? (CN_REGION[net.regionCode] || net.region) : ''));
    put('f-city', ipip ? ipip.city : (net ? net.city : ''));

    var raw = [ipip && ipip.isp, net && net.isp, net && net.domain, net && net.org];
    put('f-isp', carrierName.apply(null, raw) || (net && net.isp) || (ipip && ipip.isp) || '');
    put('f-asn', net && net.asn ? 'AS' + net.asn : '');
    put('f-org', net ? net.org : '');

    var src = [];
    src.push(dbState === 'ready' ? '归属地：GeoLite2-Country.mmdb（cdn.jsdelivr.net / Loyalsoldier/geoip）'
      : dbState === 'failed' ? '归属地库加载失败，已降级为接口数据'
      : '归属地库加载中');
    src.push(s.netSrc ? '运营商 / 省市：' + s.netSrc : s.netPending ? '运营商查询中…' : '运营商接口不可用');
    put('src', s.kind ? '该地址为' + s.kind + '，未发起外部查询。' : src.join('　·　'));
    renderRev();
  }

  function fmtCountdown(ms) {                          // 剩余时间 HH:MM:SS
    var t = Math.max(0, Math.ceil(ms / 1000)), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(Math.floor(t / 3600)) + ':' + p(Math.floor(t % 3600 / 60)) + ':' + p(t % 60);
  }

  var revTick = null;
  function stopRevTick() { if (revTick) { clearInterval(revTick); revTick = null; } }
  function startRevTick() {                             // 限流期间每秒刷新倒计时
    if (revTick) return;
    revTick = setInterval(function () {
      var rv = state.rev, d = rv && rv.domains;
      if (!state.ip || !d || !d.limited) { stopRevTick(); return; }
      if (Date.now() >= d.resetAt) {                    // 倒计时结束，额度恢复
        stopRevTick();
        rv.domains = { list: [], recovered: true };
      }
      renderRev();
    }, 1000);
  }

  function renderRev() {
    var rv = state.rev, ptr = $('f-ptr'), list = $('rev-list'), cnt = $('rev-count'), src = $('rev-src');
    var btn = $('btn-rev'), drawer = $('rev-drawer');
    var open = !!(rv && rv.open), busy = !!(rv && rv.pending), done = !!(rv && rv.done);
    var empty = function (text) {
      list.innerHTML = '';
      var sp = document.createElement('span');
      sp.className = 'empty';
      sp.textContent = text;
      list.appendChild(sp);
    };

    drawer.className = 'drawer' + (open ? ' open' : '');   // 抽屉：点击按钮后才展开
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = busy ? '查询中…' : open ? (done ? '收起' : '重试') : (done ? '展开' : '查询');
    btn.disabled = !state.ip || busy || !!(rv && rv.skipped);

    if (!state.ip) { ptr.textContent = '—'; cnt.textContent = ''; empty('—'); src.textContent = '—'; return; }
    if (rv && rv.skipped) {
      ptr.textContent = '—'; cnt.textContent = '';
      empty('该地址不属于公网可路由地址，未发起反查。');
      src.textContent = '—';
      return;
    }
    if (!rv || rv.idle) { ptr.textContent = '—'; cnt.textContent = ''; empty('—'); src.textContent = '—'; return; }
    if (busy) { ptr.textContent = '查询中…'; cnt.textContent = ''; empty('查询中…'); src.textContent = '—'; return; }

    ptr.textContent = rv.ptr === null ? '查询失败' : (rv.ptr.length ? rv.ptr.join('、') : '无 PTR 记录');

    var d = rv.domains;
    if (d === null) { cnt.textContent = ''; empty('接口暂不可用'); }
    else if (d.v6) { cnt.textContent = ''; empty('同 IP 域名查询仅支持 IPv4 地址'); }
    else if (d.limited) {
      cnt.textContent = '';
      empty((d.rate ? '请求过于频繁，' : '上游接口今日查询额度已用尽，') +
        '约 ' + fmtCountdown(d.resetAt - Date.now()) + ' 后可重试');
      startRevTick();
    }
    else if (d.recovered) { cnt.textContent = ''; empty('额度已恢复，点击「重试」即可获取域名列表'); }
    else if (!d.list.length) { cnt.textContent = '共 0 个'; empty('未查询到解析到该 IP 的域名'); }
    else {
      cnt.textContent = '共 ' + d.list.length + ' 个' + (d.cached ? ' · 本地缓存' : '');
      list.innerHTML = '';
      d.list.forEach(function (name) {
        var sp = document.createElement('span');
        sp.textContent = name;
        list.appendChild(sp);
      });
    }
    src.textContent = 'PTR：dns.alidns.com（DoH）　·　同 IP 域名：api.hackertarget.com';
  }

  function runRev(ip) {                               // 展开抽屉并发起反查请求
    stopRevTick();
    state.rev = { open: true, pending: true };
    renderRev();
    Promise.all([fetchPtr(ip), fetchSameIp(ip)]).then(function (res) {
      if (state.ip !== ip) return;
      var d = res[1];
      state.rev = {
        open: true, pending: false, ptr: res[0], domains: d,
        done: !!d && !d.limited && (Array.isArray(d.list) || d.v6 === true)
      };
      renderRev();
    });
  }

  function toggleRev() {                              // 反查域名仅在点击按钮后触发
    var ip = state.ip, rv = state.rev;
    if (!ip || !rv || rv.pending || rv.skipped) return;
    if (rv.open && rv.done) { rv.open = false; renderRev(); return; }   // 已展开且有结果：收起
    if (rv.open) { runRev(ip); return; }                                // 已展开但无有效结果：重试
    rv.open = true;                                                     // 展开
    if (rv.done) { renderRev(); return; }                               // 已有结果：直接展开，不重复请求
    runRev(ip);
  }

  function show(ip, opts) {
    opts = opts || {};
    var kind = ipKind(ip);
    stopRevTick();
    state = {
      ip: ip, isSelf: !!opts.isSelf, kind: kind,
      net: null, netSrc: '', netPending: !kind, ipip: opts.ipip || null,
      rev: kind ? { skipped: true, open: true } : { idle: true, open: false }
    };
    render();
    if (kind) { say('该地址为' + kind + '，没有归属地与运营商信息。'); return Promise.resolve(); }
    say('正在查询 ' + ip + ' …');

    return fetchNet(ip).then(function (r) {
      if (state.ip !== ip) return;
      state.net = r && r.data;
      state.netSrc = r ? r.src : '';
      state.netPending = false;
      render();
      say(r ? '查询完成。' : '运营商接口暂不可用，仅显示归属地。', !r);
    });
  }

  function ymd(d) {                                   // mmdb 构建日期（UTC）
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }

  function loadDb() {
    dbState = 'loading';
    loadMmdb(function (p) { setDb('归属地库加载中 ' + Math.round(p * 100) + '%'); })
      .then(function (d) {
        db = d; dbState = 'ready';
        setDb('归属地库已就绪 · ' + (d.bytes / 1048576).toFixed(1) + ' MB' +
          (d.build ? ' · 数据构建于 ' + ymd(d.build) : ''), 'ok');
        render();
      })
      .catch(function () {
        dbState = 'failed';
        setDb('归属地库加载失败', 'err');
        render();
      });
  }

  /* ================= 事件 ================= */
  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('q').value.trim();
    if (!v) { say('请输入要查询的 IP 地址。', true); return; }
    if (!parseIp(v)) { say('请输入合法的 IPv4 或 IPv6 地址。', true); return; }
    show(v, { isSelf: v === selfIp, ipip: v === selfIp ? selfIpip : null });
  });

  $('btn-self').addEventListener('click', function () {
    $('q').value = '';
    if (selfIp) show(selfIp, { isSelf: true, ipip: selfIpip });
  });

  $('btn-rev').addEventListener('click', toggleRev);

  $('btn-copy').addEventListener('click', function () {
    var ip = state.ip, btn = $('btn-copy');
    if (!ip) return;
    var done = function () {
      btn.textContent = '已复制';
      setTimeout(function () { btn.textContent = '复制'; }, 1200);
    };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = ip; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove(); done();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ip).then(done, fallback);
    } else fallback();
  });

  /* ================= 启动 ================= */
  render();
  loadDb();
  detectSelf().then(function (self) {
    if (!self) {
      say('无法检测本机 IP，请手动输入地址查询。', true);
      return;
    }
    selfIp = self.ip;
    selfIpip = self.ipip;
    show(selfIp, { isSelf: true, ipip: selfIpip });
  });
})();

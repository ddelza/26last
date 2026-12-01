// 설문 결과 분석 도구 (s3-result.html 에서 씀) — window.ANA
//  · 누구의 답? : 학년 · 성별 · (교사) 반 으로 거르기
//  · 보기 : 막대 / 원형 / 표, 정렬(보기 순서·많은 순), 단위(%·명)
//  · 비교 : 학년별 · 성별 · 학년×성별 · (교사) 반별 · 다른 질문의 답별(교차 분석) → 100% 띠 / 묶음 막대 / 표 + 카이제곱 검정
//  · 1~6점 : 평균·중앙값·표준편차·4점 이상, 집단별 평균 비교
//  · 순위 : 종합 순위(점수) / 1위 비율, 집단별 순위표
//  · 주관식·기타 : 답 검색, 자주 나온 낱말(집단별)
//  · 결과 문장 자동 만들기(복사), 응답 CSV·교차표 CSV, 그래프 PNG 저장, 모든 질문 한눈에 보기
//  성별은 학생 명단(years/{연도}/students 의 gender)과 학번으로 이어 붙인다. 학생 화면은 5명 미만 집단의 숫자를 숨긴다(누가 답했는지 드러나지 않게).
(function () {
  'use strict';
  var A = window.ANA = {};
  var E = function (s) { return LAB.esc(s); };
  var COL = ['#4263eb', '#f76707', '#0ca678', '#d6336c', '#7048e8', '#f59f00', '#1098ad', '#e03131', '#74b816', '#ae3ec9', '#868e96', '#495057'];
  var GCOL = ['#4263eb', '#f76707', '#0ca678', '#d6336c', '#7048e8', '#1098ad', '#f59f00', '#e03131', '#74b816', '#ae3ec9', '#868e96', '#495057', '#5c940d', '#c2255c', '#364fc7'];
  var FONT = "'Pretendard','Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif";
  A.MIN = 5;
  A.st = { grade: '', gender: '', ban: '', view: 'bar', cmp: '', cmpView: 'stack', sort: '', unit: 'pct', textQ: '' };
  A.teacher = function () { return !!(LAB.student && LAB.student.isTeacher); };
  var hideSmall = function (n) { return !A.teacher() && n > 0 && n < A.MIN; };

  // ---------- 데이터 ----------
  A.init = function (resps, roster) {
    A.resps = resps || {}; A.roster = roster || {}; A.P = {};
    Object.keys(A.resps).forEach(function (sid) {
      var rp = A.resps[sid]; if (!rp || !rp.answers || !Object.keys(rp.answers).length) return;
      var ro = A.roster[sid] || {}, g = String(rp.grade || ro.grade || ''), b = String(rp.ban || ro.ban || '');
      A.P[sid] = { grade: g, ban: g + '-' + b, gender: ro.gender === '남' || ro.gender === '여' ? ro.gender : '' };
    });
  };
  A.sids = function (f) {
    f = f || A.st;
    return Object.keys(A.P).filter(function (sid) {
      var p = A.P[sid];
      return (!f.grade || p.grade === String(f.grade)) && (!f.gender || p.gender === f.gender) && (!f.ban || p.ban === f.ban);
    });
  };
  A.sub = function (sids) { var o = {}; sids.forEach(function (s) { o[s] = A.resps[s]; }); return o; };
  A.filterLabel = function (f) {
    f = f || A.st; var l = [];
    if (f.ban) l.push(LAB.banShort(f.ban)); else if (f.grade) l.push(f.grade + '학년');
    if (f.gender) l.push(f.gender + '학생');
    return l.length ? l.join(' ') : '전교생';
  };
  A.ans = function (sid, key) { var rp = A.resps[sid]; return rp && rp.answers ? rp.answers[key] : undefined; };
  A.cats = function (q) {
    var c = (q.options || []).map(function (o, i) { return { i: i, label: q.type === 'scale' ? o : LAB.circled(i) + ' ' + o, short: q.type === 'scale' ? (i + 1) + '점' : LAB.circled(i) }; });
    if (q.etc && q.type === 'choice' && !q.rank) c.push({ i: c.length, label: '기타(직접 쓰기)', short: '기타', etc: true });
    return c;
  };
  A.single = function (q) { return q.type === 'scale' || !!q.rank || (q.type === 'choice' && !q.multi); };
  // 이 답이 고른 칸 번호들 (순위는 1위만, 기타는 맨 끝 칸)
  A.picks = function (q, a) {
    if (!LAB.isAnswered(q, a) || q.type === 'open') return null;
    if (q.type === 'scale' || q.rank) return [a.sel[0]];
    var p = (a.sel || []).slice();
    if (q.etc && a.etc && String(a.etc).trim()) p.push((q.options || []).length);
    return p;
  };
  A.count = function (q, key, sids) {
    var cats = A.cats(q), c = cats.map(function () { return 0; }), n = 0, picksN = 0;
    sids.forEach(function (sid) {
      var p = A.picks(q, A.ans(sid, key)); if (!p) return;
      n++; picksN += p.length; p.forEach(function (i) { if (c[i] !== undefined) c[i]++; });
    });
    var r = { n: n, c: c, cats: cats, avgPicks: n ? picksN / n : 0 };
    if (q.type === 'scale') {
      var vals = []; c.forEach(function (k, i) { for (var j = 0; j < k; j++) vals.push(i + 1); });
      var m = vals.reduce(function (s, v) { return s + v; }, 0) / (n || 1);
      r.mean = n ? m : 0;
      r.median = n ? (n % 2 ? vals[(n - 1) / 2] : (vals[n / 2 - 1] + vals[n / 2]) / 2) : 0;
      r.sd = n ? Math.sqrt(vals.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0) / n) : 0;
      r.hi = c[3] + c[4] + c[5];
    }
    return r;
  };
  A.answeredSids = function (q, key, sids) { return sids.filter(function (sid) { return LAB.isAnswered(q, A.ans(sid, key)); }); };
  var r1 = function (x) { return Math.round(x * 10) / 10; };
  var pct = LAB.pct;

  // ---------- 비교 기준 ----------
  A.groupers = function (items, curKey) {
    var gs = [{ id: '', label: '비교 안 함' },
      { id: 'grade', label: '🎓 학년별', keys: ['1', '2', '3'], lab: function (k) { return k + '학년'; }, of: function (sid) { return [A.P[sid].grade]; } },
      { id: 'gender', label: '🚻 성별', keys: ['남', '여'], lab: function (k) { return k + '학생'; }, of: function (sid) { return [A.P[sid].gender]; } },
      { id: 'gg', label: '🎓×🚻 학년·성별', keys: ['1남', '1여', '2남', '2여', '3남', '3여'], lab: function (k) { return k[0] + '학년 ' + k.slice(1); }, of: function (sid) { var p = A.P[sid]; return [p.grade + p.gender]; } }];
    if (A.teacher()) gs.push({ id: 'ban', label: '🏫 반별 (교사만)', keys: LAB.BANS.slice(), lab: LAB.banShort, of: function (sid) { return [A.P[sid].ban]; } });
    (items || []).forEach(function (it) {
      if (it.key === curKey || it.q.type === 'open') return;
      var cats = A.cats(it.q);
      gs.push({ id: 'q:' + it.key, cross: true, label: '🔗 ' + LAB.banShort(it.ban) + ' ' + it.out.no + '모둠 질문의 답별 — ' + it.q.q.replace(/\s+/g, ' ').slice(0, 30),
        keys: cats.map(function (c) { return String(c.i); }), lab: function (k) { return cats[+k].label + (it.q.rank ? ' (1위)' : ''); },
        of: function (sid) { var p = A.picks(it.q, A.ans(sid, it.key)); return p ? p.map(String) : []; }, item: it });
    });
    return gs;
  };
  A.groupsFor = function (gr, sids) {
    return gr.keys.map(function (k) { return { k: k, label: gr.lab(k), sids: sids.filter(function (sid) { return gr.of(sid).indexOf(k) >= 0; }) }; })
      .filter(function (g) { return g.sids.length; });
  };

  // ---------- 통계: 카이제곱 독립성 검정 ----------
  function gln(x) {
    var c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); var s = 1.000000000190015;
    for (var j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function gammaP(a, x) {
    if (x <= 0) return 0;
    if (x < a + 1) {
      var ap = a, sum = 1 / a, del = sum;
      for (var n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; }
      return sum * Math.exp(-x + a * Math.log(x) - gln(a));
    }
    var b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (var i = 1; i < 500; i++) {
      var an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var dl = d * c; h *= dl; if (Math.abs(dl - 1) < 1e-12) break;
    }
    return 1 - Math.exp(-x + a * Math.log(x) - gln(a)) * h;
  }
  // tab[행=보기][열=집단]
  A.chi2 = function (tab) {
    var rows = tab.filter(function (r) { return r.some(function (v) { return v > 0; }); });
    if (rows.length < 2) return null;
    var nc = rows[0].length, colS = [], tot = 0;
    for (var j = 0; j < nc; j++) { colS[j] = rows.reduce(function (s, r) { return s + r[j]; }, 0); tot += colS[j]; }
    var cols = []; for (j = 0; j < nc; j++) if (colS[j] > 0) cols.push(j);
    if (cols.length < 2) return null;
    var chi = 0, small = 0, cells = 0;
    rows.forEach(function (r) {
      var rs = r.reduce(function (s, v) { return s + v; }, 0);
      cols.forEach(function (j) { var e = rs * colS[j] / tot; cells++; if (e < 5) small++; chi += (r[j] - e) * (r[j] - e) / e; });
    });
    var df = (rows.length - 1) * (cols.length - 1);
    var V = Math.sqrt(chi / (tot * Math.min(rows.length - 1, cols.length - 1)));
    return { chi: chi, df: df, p: Math.max(0, 1 - gammaP(df / 2, chi / 2)), small: small / cells, n: tot, V: V };
  };

  // ---------- SVG 그래프 ----------
  // 그래프 폭: 화면(카드) 폭에 맞춘다 — 340~640. L(n) = 폭에 맞춘 글자 수
  var W0 = function () { return A.W || 640; }, L = function (n) { return Math.max(8, Math.round(n * W0() / 640)); };
  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function svg(w, h, body, name) {
    return '<div class="ana-fig"><svg class="ana-svg" viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" font-family="' + FONT + '" data-name="' + LAB.escAttr(name || '그래프') + '">' +
      '<rect width="' + w + '" height="' + h + '" fill="#ffffff"/>' + body + '</svg><div class="ana-png-row"><button type="button" class="ana-png" title="그래프를 그림 파일로 저장">🖼 그림 저장</button></div></div>';
  }
  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + (o.size || 13) + '"' + (o.bold ? ' font-weight="700"' : '') + ' fill="' + (o.fill || '#343a40') + '"' + (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + '>' + E(s) + '</text>';
  }
  // rows: [{label, v, txt, color, hl}]
  A.barsSvg = function (rows, o) {
    o = o || {};
    var W = W0(), RH = 44, top = o.title ? 30 : 4, bw = W - 124, H = top + rows.length * RH + 4;
    var max = o.max || Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1e-9]));
    var b = o.title ? txt(0, 18, o.title, { size: 15, bold: true, fill: '#212529' }) : '';
    rows.forEach(function (r, i) {
      var y = top + i * RH;
      b += txt(0, y + 14, trunc(r.label, L(46)), { bold: r.hl, size: 13.5 });
      b += '<rect x="0" y="' + (y + 20) + '" width="' + bw + '" height="16" rx="5" fill="#f1f3f5"/>';
      if (r.v > 0) b += '<rect x="0" y="' + (y + 20) + '" width="' + Math.max(3, r.v / max * bw) + '" height="16" rx="5" fill="' + (r.color || COL[0]) + '" opacity="' + (r.hl ? 1 : 0.78) + '"/>';
      b += txt(bw + 8, y + 33, r.txt, { bold: true, fill: '#212529' });
    });
    return svg(W, H, b, o.name);
  };
  A.pieSvg = function (rows, o) {
    o = o || {};
    var W = W0(), R = 112, ri = 60, cx = W / 2, cy = 128, tot = rows.reduce(function (s, r) { return s + r.v; }, 0), b = '';
    if (o.title) b += txt(0, 18, o.title, { size: 15, bold: true, fill: '#212529' });
    var a0 = -Math.PI / 2, P = function (r, a) { return (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2); };
    rows.forEach(function (r) {
      if (!r.v || !tot) return;
      var a1 = a0 + r.v / tot * 2 * Math.PI;
      if (r.v >= tot) b += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (R + ri) / 2 + '" fill="none" stroke="' + r.color + '" stroke-width="' + (R - ri) + '"/>';
      else {
        var lg = a1 - a0 > Math.PI ? 1 : 0;
        b += '<path d="M' + P(R, a0) + ' A' + R + ' ' + R + ' 0 ' + lg + ' 1 ' + P(R, a1) + ' L' + P(ri, a1) + ' A' + ri + ' ' + ri + ' 0 ' + lg + ' 0 ' + P(ri, a0) + ' Z" fill="' + r.color + '" stroke="#fff" stroke-width="2"/>';
      }
      var share = r.v / tot;
      if (share >= 0.05) { var am = (a0 + a1) / 2, rm = (R + ri) / 2; b += txt(cx + rm * Math.cos(am), cy + rm * Math.sin(am) + 5, Math.round(share * 100) + '%', { size: 13, bold: true, fill: '#fff', anchor: 'middle' }); }
      a0 = a1;
    });
    b += txt(cx, cy - 2, o.center || '', { size: 20, bold: true, fill: '#212529', anchor: 'middle' }) + txt(cx, cy + 18, o.centerSub || '', { size: 12, fill: '#868e96', anchor: 'middle' });
    var ly = cy + R + 28;
    rows.forEach(function (r, i) {
      var y = ly + i * 24;
      b += '<rect x="6" y="' + (y - 11) + '" width="14" height="14" rx="3" fill="' + r.color + '"/>' + txt(28, y, trunc(r.label, L(40)), { size: 13.5 }) + txt(W - 4, y, r.txt, { size: 13, bold: true, anchor: 'end' });
    });
    return svg(W, ly + rows.length * 24, b, o.name);
  };
  // 100% 띠: groups=[{label,n,c:[]}], cats
  A.stackSvg = function (groups, cats, o) {
    o = o || {};
    var W = W0(), LX = W < 480 ? 92 : 128, bw = W - LX - 4, RH = 40, top = o.title ? 30 : 4, b = o.title ? txt(0, 18, o.title, { size: 15, bold: true, fill: '#212529' }) : '';
    groups.forEach(function (g, gi) {
      var y = top + gi * RH, x = LX, tot = g.c.reduce(function (s, v) { return s + v; }, 0) || 1;
      b += txt(0, y + 16, trunc(g.label, LX < 100 ? 7 : 11), { size: 13, bold: true }) + txt(0, y + 31, g.n + '명', { size: 11, fill: '#868e96' });
      g.c.forEach(function (v, i) {
        if (!v) return; var w = v / tot * bw;
        b += '<rect x="' + x.toFixed(1) + '" y="' + (y + 4) + '" width="' + w.toFixed(1) + '" height="28" fill="' + COL[i % COL.length] + '" stroke="#fff" stroke-width="1"/>';
        if (w >= 34) b += txt(x + w / 2, y + 23, Math.round(v / tot * 100) + '%', { size: 12, bold: true, fill: '#fff', anchor: 'middle' });
        x += w;
      });
    });
    var ly = top + groups.length * RH + 18;
    cats.forEach(function (c, i) { var y = ly + i * 22; b += '<rect x="' + LX + '" y="' + (y - 11) + '" width="14" height="14" rx="3" fill="' + COL[i % COL.length] + '"/>' + txt(LX + 22, y, trunc(c.label, L(40)), { size: 13 }); });
    return svg(W, ly + cats.length * 22, b, o.name);
  };
  // 묶음 막대: 보기마다 집단 막대. vals[cat][group] = {v, txt}
  A.groupedSvg = function (cats, groups, vals, o) {
    o = o || {};
    var W = W0(), LX = W < 480 ? 80 : 112, bw = W - LX - 66, top = o.title ? 30 : 4, b = o.title ? txt(0, 18, o.title, { size: 15, bold: true, fill: '#212529' }) : '', y = top;
    var max = o.max || Math.max.apply(null, [].concat.apply([], vals.map(function (r) { return r.map(function (x) { return x.v; }); })).concat([1e-9]));
    cats.forEach(function (c, ci) {
      b += txt(0, y + 15, trunc(c.label, L(48)), { size: 13.5, bold: true }); y += 22;
      groups.forEach(function (g, gi) {
        var x = vals[ci][gi];
        b += txt(LX - 8, y + 12, trunc(g.label, LX < 100 ? 6 : 9), { size: 12, fill: '#495057', anchor: 'end' });
        b += '<rect x="' + LX + '" y="' + (y + 1) + '" width="' + bw + '" height="14" rx="4" fill="#f1f3f5"/>';
        if (x.v > 0) b += '<rect x="' + LX + '" y="' + (y + 1) + '" width="' + Math.max(3, x.v / max * bw) + '" height="14" rx="4" fill="' + GCOL[gi % GCOL.length] + '"/>';
        b += txt(LX + bw + 6, y + 13, x.txt, { size: 12, bold: true });
        y += 19;
      });
      y += 8;
    });
    return svg(W, y, b, o.name);
  };

  // ---------- 결과 문장 ----------
  function sentence(q, r, who) {
    if (!r.n) return '';
    if (q.type === 'scale') return who + ' ' + r.n + '명 중 ' + r.hi + '명(' + pct(r.hi, r.n) + '%)이 4점 이상을 골랐어요. 평균은 ' + r1(r.mean) + '점이에요.';
    var top = 0; r.c.forEach(function (v, i) { if (v > r.c[top]) top = i; });
    var lab = r.cats[top].label.replace(/^[①-⑩]\s*/, '');
    if (q.rank) return who + ' ' + r.n + '명 중 ' + r.c[top] + '명(' + pct(r.c[top], r.n) + '%)이 "' + lab + '"을(를) 1위로 꼽았어요.';
    return who + ' ' + r.n + '명 중 ' + r.c[top] + '명(' + pct(r.c[top], r.n) + '%)이 "' + lab + '"을(를) 골랐어요.' + (q.multi ? ' (여러 개 고를 수 있는 질문)' : '');
  }

  // ---------- 화면 ----------
  var cur = null, items = [], mount = null;
  A.render = function (el, it, allItems) {
    mount = el; cur = it; items = allItems || [];
    A.W = Math.max(340, Math.min(640, Math.round(el.clientWidth || 640)));
    var gs = A.groupers(items, it.key);
    if (!gs.some(function (g) { return g.id === A.st.cmp; })) A.st.cmp = '';
    if (!A.teacher()) A.st.ban = '';
    var q = it.q, views = q.type === 'open' ? [] : q.rank ? [['bar', '🏅 종합 순위'], ['pie', '🥧 1위 비율'], ['table', '📋 표']] :
      A.single(q) ? [['bar', '📊 막대'], ['pie', '🥧 원형'], ['table', '📋 표']] : [['bar', '📊 막대'], ['table', '📋 표']];
    if (views.length && !views.some(function (v) { return v[0] === A.st.view; })) A.st.view = 'bar';
    var chip = function (f, v, l) { return '<button type="button" data-f="' + f + '" data-v="' + v + '" class="' + (String(A.st[f]) === String(v) ? 'on' : '') + '">' + l + '</button>'; };
    var bans = LAB.BANS.filter(function (b) { return b !== 'T' && (!A.st.grade || b.split('-')[0] === String(A.st.grade)); });
    var gr = gs.filter(function (g) { return g.id === A.st.cmp; })[0];
    var cmpViews = !gr || !gr.id || q.type === 'open' ? [] : q.rank ? [['grouped', '📊 묶음 막대'], ['table', '📋 표']] :
      q.type === 'scale' ? [['mean', '📈 평균 비교'], ['stack', '🟦 100% 띠'], ['grouped', '📊 묶음 막대'], ['table', '📋 표']] :
      A.single(q) ? [['stack', '🟦 100% 띠'], ['grouped', '📊 묶음 막대'], ['table', '📋 표']] : [['grouped', '📊 묶음 막대'], ['table', '📋 표']];
    if (cmpViews.length && !cmpViews.some(function (v) { return v[0] === A.st.cmpView; })) A.st.cmpView = cmpViews[0][0];
    el.innerHTML = '<div class="ana-ctl">' +
      '<div class="ana-row"><span class="ana-k">👥 누구의 답?</span><span class="gf">' + chip('grade', '', '전체 학년') + chip('grade', 1, '1학년') + chip('grade', 2, '2학년') + chip('grade', 3, '3학년') + '</span>' +
      '<span class="gf">' + chip('gender', '', '남녀 모두') + chip('gender', '남', '남학생') + chip('gender', '여', '여학생') + '</span>' +
      (A.teacher() ? '<select class="ana-sel" data-s="ban"><option value="">모든 반</option>' + bans.map(function (b) { return '<option value="' + b + '"' + (A.st.ban === b ? ' selected' : '') + '>' + LAB.banShort(b) + '만</option>'; }).join('') + '</select>' : '') + '</div>' +
      (views.length ? '<div class="ana-row"><span class="ana-k">📊 보기</span><span class="gf">' + views.map(function (v) { return chip('view', v[0], v[1]); }).join('') + '</span>' +
        (q.type === 'choice' && !q.rank ? '<span class="gf">' + chip('sort', '', '보기 순서') + chip('sort', 'desc', '많은 순') + '</span>' : '') +
        '<span class="gf">' + chip('unit', 'pct', '%') + chip('unit', 'n', '명') + '</span></div>' : '') +
      '<div class="ana-row"><span class="ana-k">⚖️ 비교</span><select class="ana-sel wide" data-s="cmp">' + gs.map(function (g) { return '<option value="' + LAB.escAttr(g.id) + '"' + (g.id === A.st.cmp ? ' selected' : '') + '>' + E(g.label) + '</option>'; }).join('') + '</select>' +
        (cmpViews.length ? '<span class="gf">' + cmpViews.map(function (v) { return chip('cmpView', v[0], v[1]); }).join('') + '</span>' : '') + '</div>' +
      '</div><div id="anaBody"></div>';
    paintBody(gr);
    el.onclick = onClick; el.onchange = onChange;
  };
  function onClick(e) {
    var b = e.target.closest('button[data-f]');
    if (b) { A.st[b.dataset.f] = b.dataset.v; if (b.dataset.f === 'grade') A.st.ban = ''; A.render(mount, cur, items); if (A.onFilter) A.onFilter(); return; }
    var p = e.target.closest('.ana-png'); if (p) return savePng(p.closest('.ana-fig').querySelector('svg'));
    var cp = e.target.closest('[data-copy]'); if (cp) { copyText(document.getElementById(cp.dataset.copy).innerText, cp); return; }
    if (e.target.closest('#anaCsv')) return csvAnswers();
    if (e.target.closest('#anaXcsv')) return csvCross();
  }
  function onChange(e) {
    var s = e.target.closest('select[data-s]'); if (!s) return;
    A.st[s.dataset.s] = s.value; if (s.dataset.s === 'cmp' && A.st.cmp.indexOf('q:') === 0 && A.st.cmpView === 'stack' && !A.single(cur.q)) A.st.cmpView = 'grouped';
    A.render(mount, cur, items); if (s.dataset.s === 'ban' && A.onFilter) A.onFilter();
  }
  function copyText(t, btn) {
    var ok = function () { var o = btn.textContent; btn.textContent = '✓ 복사했어요'; setTimeout(function () { btn.textContent = o; }, 1400); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, function () { prompt('복사해서 쓰세요', t); });
    else prompt('복사해서 쓰세요', t);
  }

  function respLine(sids) {
    var c = { g: { 1: 0, 2: 0, 3: 0 }, s: { '남': 0, '여': 0 } };
    sids.forEach(function (sid) { var p = A.P[sid]; c.g[p.grade] = (c.g[p.grade] || 0) + 1; if (p.gender) c.s[p.gender]++; });
    return '<div class="res-n">🎯 대상 <b>' + E(A.filterLabel()) + '</b> · 이 질문에 답한 사람 <b>' + sids.length + '명</b>' +
      '<span class="dc-muted"> (1학년 ' + c.g[1] + ' · 2학년 ' + c.g[2] + ' · 3학년 ' + c.g[3] + ' / 남 ' + c.s['남'] + ' · 여 ' + c.s['여'] + ')</span></div>';
  }
  function valTxt(v, n) { return A.st.unit === 'n' ? v + '명' : pct(v, n) + '% (' + v + ')'; }

  function paintBody(gr) {
    var q = cur.q, key = cur.key, base = A.sids(), sids = A.answeredSids(q, key, base), h = respLine(sids);
    var body = document.getElementById('anaBody');
    if (!sids.length) { body.innerHTML = h + '<div class="empty-state">이 대상에서는 아직 응답이 없어요.</div>'; return; }
    if (hideSmall(sids.length)) { body.innerHTML = h + '<div class="empty-state">🔒 응답이 ' + A.MIN + '명보다 적어서 숫자를 숨겨요. (누가 어떻게 답했는지 드러나지 않게) 대상을 넓혀 보세요.</div>'; return; }
    var cmp = gr && gr.id ? gr : null;
    if (q.type === 'open') h += cmp ? openCompare(q, key, sids, cmp) : openHtml(q, key, sids);
    else if (cmp) h += compareHtml(q, key, sids, cmp);
    else h += singleHtml(q, key, sids);
    // 결과 문장
    var r = q.type === 'open' ? null : A.count(q, key, sids), sents = [];
    if (r) sents.push(sentence(q, r, A.filterLabel()));
    if (r && cmp && q.type !== 'open') {
      A.groupsFor(cmp, sids).forEach(function (g) { if (!hideSmall(g.sids.length)) sents.push('· ' + g.label + ': ' + sentence(q, A.count(q, key, g.sids), '').trim()); });
    }
    if (sents.length) h += '<div class="ana-sum"><div class="ana-sum-h">📝 결과를 문장으로 <button type="button" class="btn small ghost" data-copy="anaSumT">📋 복사</button></div><div id="anaSumT">' + sents.map(E).join('<br>') + '</div>' +
      '<div class="dc-muted" style="margin-top:4px">보고서·캔바에 붙여 쓰기 전에 숫자가 위 그래프와 맞는지 한 번 더 확인해요.</div></div>';
    h += '<div class="btn-row ana-dl"><button type="button" class="btn ghost small" id="anaCsv">⬇️ 응답 내려받기 (CSV · 지금 대상)</button>' + (cmp && q.type !== 'open' ? '<button type="button" class="btn ghost small" id="anaXcsv">⬇️ 비교표 내려받기 (CSV)</button>' : '') + '</div>';
    body.innerHTML = h;
    var tq = document.getElementById('anaTq');
    if (tq) { tq.value = A.st.textQ; tq.addEventListener('input', function () { A.st.textQ = tq.value; paintTexts(); }); paintTexts(); }
  }

  // --- 비교 없이 한 대상 ---
  function catRows(q, r) {
    var rows = r.cats.map(function (c, i) { return { i: i, label: c.label, v: r.c[i] }; });
    var max = Math.max.apply(null, r.c.concat([0]));
    rows.forEach(function (x) { x.hl = x.v === max && max > 0; x.color = q.type === 'scale' ? scaleCol(x.i) : COL[x.i % COL.length]; });
    if (A.st.sort === 'desc' && q.type === 'choice') rows.sort(function (a, b) { return b.v - a.v || a.i - b.i; });
    return rows;
  }
  function scaleCol(i) { return ['#e03131', '#f76707', '#fab005', '#82c91e', '#20c997', '#1c7ed6'][i] || COL[0]; }
  function singleHtml(q, key, sids) {
    var r = A.count(q, key, sids), h = '', who = A.filterLabel();
    if (q.rank) {
      if (A.st.view === 'pie') h += A.pieSvg(catRows(q, r).map(function (x) { x.txt = pct(x.v, r.n) + '% (' + x.v + ')'; return x; }), { title: '1위로 꼽은 보기', center: r.n + '명', centerSub: who, name: '1위 비율' });
      else h += LAB.resultHtml(q, A.sub(sids), key, { byGrade: false }).replace(/^<div class="res-n">.*?<\/div>/, '');
      return h;
    }
    if (q.type === 'scale') {
      h += '<div class="sc-sum ana-stats"><div><b>' + r1(r.mean) + '점</b><small>평균</small></div><div><b>' + r.median + '점</b><small>가운데 값(중앙값)</small></div><div><b>' + r1(r.sd) + '</b><small>흩어진 정도(표준편차)</small></div>' +
        '<div><b>' + pct(r.hi, r.n) + '%</b><small>4점 이상 (' + r.hi + '명)</small></div><div><b>' + pct(r.n - r.hi, r.n) + '%</b><small>3점 이하 (' + (r.n - r.hi) + '명)</small></div></div>';
    }
    if (q.multi) h += '<div class="sc-sum ana-stats"><div><b>' + r1(r.avgPicks) + '개</b><small>한 사람이 고른 보기 수(평균)</small></div></div>';
    var rows = catRows(q, r);
    rows.forEach(function (x) { x.txt = valTxt(x.v, r.n); });
    if (A.st.view === 'pie') h += A.pieSvg(rows, { center: r.n + '명', centerSub: who, name: '원형그래프' });
    else if (A.st.view === 'table') {
      h += '<table class="ana-tb"><tr><th>보기</th><th>명</th><th>비율</th>' + (q.type === 'scale' ? '<th>누적</th>' : '') + '</tr>';
      var cum = 0;
      rows.forEach(function (x) { cum += x.v; h += '<tr class="' + (x.hl ? 'hl' : '') + '"><td>' + E(x.label) + '</td><td>' + x.v + '</td><td>' + pct(x.v, r.n) + '%</td>' + (q.type === 'scale' ? '<td>' + pct(cum, r.n) + '%</td>' : '') + '</tr>'; });
      h += '<tr class="sum"><td>답한 사람</td><td>' + r.n + '</td><td>' + (q.multi ? '-' : '100%') + '</td>' + (q.type === 'scale' ? '<td></td>' : '') + '</tr></table>';
    } else h += A.barsSvg(rows, { max: A.st.unit === 'n' ? 0 : Math.max.apply(null, rows.map(function (x) { return x.v; }).concat([1])), name: '막대그래프' });
    if (q.multi) h += '<div class="dc-muted">※ 여러 개 고를 수 있는 질문이라 비율을 더하면 100%가 넘어요. (원형그래프는 쓰지 않아요)</div>';
    if (q.etc) h += textsBlock('✍️ "기타"에 쓴 답', true);
    return h;
  }

  // --- 비교 ---
  function compareHtml(q, key, sids, gr) {
    var all = A.groupsFor(gr, sids), shown = all.filter(function (g) { return !hideSmall(g.sids.length); }), hidden = all.length - shown.length, h = '';
    if (gr.cross) h += '<div class="tip" style="margin-bottom:8px">🔗 <b>교차 분석</b> — "' + E(gr.item.q.q.replace(/\s+/g, ' ').slice(0, 60)) + '"에 어떻게 답한 사람이 이 질문에는 어떻게 답했는지 봐요. 두 질문에 모두 답한 사람만 세요.' + (gr.item.q.multi ? ' 그 질문은 여러 개 고르기라 한 사람이 여러 집단에 들어갈 수 있어요.' : '') + '</div>';
    if (hidden) h += '<div class="dc-muted" style="margin-bottom:6px">🔒 응답이 ' + A.MIN + '명보다 적은 집단 ' + hidden + '개는 숨겼어요.</div>';
    if (!shown.length) return h + '<div class="empty-state">비교할 집단이 없어요.</div>';
    var rs = shown.map(function (g) { var r = A.count(q, key, g.sids); r.label = g.label; return r; }), cats = rs[0].cats, v = A.st.cmpView;
    if (q.rank) return h + rankCompare(q, key, shown, rs, v);
    var unit = function (c, n) { return A.st.unit === 'n' ? { v: c, txt: c + '명' } : { v: pct(c, n), txt: pct(c, n) + '%' }; };
    if (v === 'mean' && q.type === 'scale') {
      h += A.barsSvg(rs.map(function (r, i) { return { label: r.label + ' (' + r.n + '명)', v: r.mean, txt: r1(r.mean) + '점', color: GCOL[i % GCOL.length] }; }), { max: 6, title: '평균 점수 (1~6점)', name: '평균 비교' });
      h += A.barsSvg(rs.map(function (r, i) { return { label: r.label, v: pct(r.hi, r.n), txt: pct(r.hi, r.n) + '%', color: GCOL[i % GCOL.length] }; }), { max: 100, title: '4점 이상을 고른 비율', name: '4점 이상 비율' });
    } else if (v === 'stack') h += A.stackSvg(rs.map(function (r) { return { label: r.label, n: r.n, c: r.c }; }), cats, { name: '100% 띠그래프' });
    else if (v === 'grouped') h += A.groupedSvg(cats, rs, cats.map(function (c, ci) { return rs.map(function (r) { return unit(r.c[ci], r.n); }); }), { max: A.st.unit === 'n' ? 0 : 0, name: '묶음 막대그래프' });
    // 표 (항상)
    h += '<div class="ana-scroll"><table class="ana-tb"><tr><th>보기</th>' + rs.map(function (r) { return '<th>' + E(r.label) + '</th>'; }).join('') + '</tr>';
    cats.forEach(function (c, ci) {
      var ps = rs.map(function (r) { return pct(r.c[ci], r.n); }), mx = Math.max.apply(null, ps), mn = Math.min.apply(null, ps);
      h += '<tr><td>' + E(c.label) + '</td>' + rs.map(function (r, j) { return '<td class="' + (rs.length > 1 && ps[j] === mx && mx !== mn ? 'mx' : '') + '">' + ps[j] + '%<small> (' + r.c[ci] + ')</small></td>'; }).join('') + '</tr>';
    });
    if (q.type === 'scale') {
      h += '<tr class="sum"><td>평균</td>' + rs.map(function (r) { return '<td>' + r1(r.mean) + '점</td>'; }).join('') + '</tr>';
      h += '<tr class="sum"><td>4점 이상</td>' + rs.map(function (r) { return '<td>' + pct(r.hi, r.n) + '%</td>'; }).join('') + '</tr>';
    }
    h += '<tr class="sum"><td>답한 사람</td>' + rs.map(function (r) { return '<td>' + r.n + '명</td>'; }).join('') + '</tr></table></div>';
    h += '<div class="dc-muted">진하게 표시한 칸은 그 보기를 가장 많이 고른 집단이에요.' + (q.multi ? ' 여러 개 고르기라 세로로 더하면 100%가 넘어요.' : '') + '</div>';
    // 검정
    if (A.single(q) && !(gr.cross && gr.item.q.multi)) {
      var t = A.chi2(cats.map(function (c, ci) { return rs.map(function (r) { return r.c[ci]; }); }));
      if (t) {
        var sig = t.p < 0.05;
        h += '<details class="grade-table ana-test"><summary>🧪 이 차이, 우연일까? (카이제곱 검정) — ' + (sig ? '<b style="color:#d6336c">의미 있는 차이로 보여요</b>' : '<b>우연일 수도 있어요</b>') + '</summary>' +
          '<p style="line-height:1.7;margin:8px 0 0">집단마다 고른 답의 비율이 다른 게 <b>우연히 생긴 차이인지</b> 계산해 봤어요.<br>' +
          'p값 = <b>' + (t.p < 0.001 ? '0.001보다 작음' : t.p.toFixed(3)) + '</b> → ' + (sig ? '0.05보다 작아서, 집단에 따라 답이 <b>정말로 다르다</b>고 말할 근거가 있어요.' : '0.05보다 커서, 이 정도 차이는 <b>우연히도 생길 수 있어요</b>. "차이가 있다"고 단정하지 않아요.') +
          '<br><span class="dc-muted">χ² = ' + r1(t.chi) + ', 자유도 ' + t.df + ', 크라메르 V = ' + t.V.toFixed(2) + ' (0.1 작음 · 0.3 중간 · 0.5 큼)' + (t.small > 0.2 ? ' · ⚠️ 응답이 적은 칸이 많아 결과가 불안정해요' : '') + '</span></p></details>';
      }
    }
    return h;
  }
  function rankCompare(q, key, shown, rs, v) {
    var ts = shown.map(function (g) { return LAB.tally(q, A.sub(g.sids), key); }), allT = LAB.tally(q, A.sub([].concat.apply([], shown.map(function (g) { return g.sids; }))), key);
    var ord = LAB.rankPlaces(allT).ord, pl = ts.map(function (t) { return LAB.rankPlaces(t).place; }), h = '';
    if (v === 'grouped') {
      var cats = ord.map(function (i) { return { label: q.options[i] }; });
      h += A.groupedSvg(cats, rs, ord.map(function (i) { return ts.map(function (t) { var a = t.n ? t.score[i] / t.n : 0; return { v: a, txt: r1(a) + '점' }; }); }), { title: '1인당 평균 점수 (1위 ' + allT.K + '점 …)', name: '순위 비교' });
    }
    h += '<div class="ana-scroll"><table class="ana-tb"><tr><th>보기 (전체 순위)</th>' + rs.map(function (r) { return '<th>' + E(r.label) + '</th>'; }).join('') + '</tr>' +
      ord.map(function (i, k) { return '<tr><td><b>' + (k + 1) + '.</b> ' + E(q.options[i]) + '</td>' + ts.map(function (t, j) { return '<td class="' + (pl[j][i] === 1 ? 'mx' : '') + '">' + pl[j][i] + '위<small> (' + t.score[i] + '점)</small></td>'; }).join('') + '</tr>'; }).join('') +
      '<tr class="sum"><td>답한 사람</td>' + ts.map(function (t) { return '<td>' + t.n + '명</td>'; }).join('') + '</tr></table></div>';
    return h;
  }

  // --- 주관식 · 기타 ---
  function textsOf(q, key, sids) {
    return sids.map(function (sid) {
      var a = A.ans(sid, key), t = q.type === 'open' ? String(a || '').trim() : (a && a.etc ? String(a.etc).trim() : '');
      return t ? { sid: sid, text: t, grade: A.P[sid].grade, gender: A.P[sid].gender } : null;
    }).filter(Boolean);
  }
  function wordsHtml(texts, n) {
    var w = LAB.topWords(texts, n || 14);
    return w.length ? w.map(function (x) { return '<span class="word" style="font-size:' + (0.78 + Math.min(x[1], 12) * 0.05) + 'rem">' + E(x[0]) + ' <small>' + x[1] + '</small></span>'; }).join('') : '<span class="dc-muted">두 번 넘게 나온 낱말이 없어요.</span>';
  }
  function textsBlock(title, closed) {
    return '<details class="texts ana-texts"' + (closed ? '' : ' open') + '><summary>' + title + ' <span id="anaTn"></span></summary>' +
      '<div class="findbox" style="margin:8px 0"><input type="text" id="anaTq" placeholder="🔎 답에서 낱말 찾기 (예: 시끄러, 급식)" autocomplete="off"></div><ul id="anaTexts"></ul></details>';
  }
  function paintTexts() {
    var ul = document.getElementById('anaTexts'); if (!ul) return;
    var list = textsOf(cur.q, cur.key, A.answeredSids(cur.q, cur.key, A.sids())), w = String(A.st.textQ || '').trim().split(/\s+/).filter(Boolean);
    var hit = list.filter(function (x) { return w.every(function (k) { return x.text.indexOf(k) >= 0; }); });
    document.getElementById('anaTn').textContent = '(' + (w.length ? hit.length + ' / ' : '') + list.length + '개)';
    ul.innerHTML = hit.map(function (x) {
      var t = E(x.text); w.forEach(function (k) { t = t.split(E(k)).join('<mark>' + E(k) + '</mark>'); });
      return '<li><span class="g g' + x.grade + '">' + x.grade + '학년' + (x.gender ? ' ' + x.gender : '') + '</span> ' + t + '</li>';
    }).join('') || '<li class="dc-muted">찾는 낱말이 들어간 답이 없어요.</li>';
  }
  function openHtml(q, key, sids) {
    var texts = textsOf(q, key, sids);
    return '<div class="words"><div class="words-t">🔤 자주 나온 낱말 <span class="dc-muted">(컴퓨터가 대충 센 것이라 참고만 해요)</span></div>' + wordsHtml(texts) + '</div>' + textsBlock('✍️ 모든 답 보기', false);
  }
  function openCompare(q, key, sids, gr) {
    var gs = A.groupsFor(gr, sids).filter(function (g) { return !hideSmall(g.sids.length); });
    return '<div class="ana-wgrid">' + gs.map(function (g) {
      var t = textsOf(q, key, g.sids);
      return '<div class="ana-wcell"><div class="words-t"><b>' + E(g.label) + '</b> <span class="dc-muted">답 ' + t.length + '개</span></div>' + wordsHtml(t, 10) + '</div>';
    }).join('') + '</div>' + textsBlock('✍️ 모든 답 보기 (지금 대상)', true);
  }

  // ---------- 내려받기 ----------
  function csvAnswers() {
    var q = cur.q, rows = [['학년', '반', '성별', '응답']];
    A.answeredSids(q, cur.key, A.sids()).forEach(function (sid) { var p = A.P[sid]; rows.push([p.grade, p.ban.split('-')[1], p.gender, LAB.ansText(q, A.ans(sid, cur.key))]); });
    var h = rows.shift(); rows.sort(function (a, b) { return (a[0] - b[0]) || (a[1] - b[1]) || String(a[2]).localeCompare(String(b[2])); });
    LAB.downloadCsv('설문응답_' + cur.ban + '_' + cur.out.no + '모둠_' + A.filterLabel().replace(/\s+/g, '') + '.csv', [h].concat(rows));
  }
  function csvCross() {
    var q = cur.q, gr = A.groupers(items, cur.key).filter(function (g) { return g.id === A.st.cmp; })[0]; if (!gr) return;
    var gs = A.groupsFor(gr, A.answeredSids(q, cur.key, A.sids())).filter(function (g) { return !hideSmall(g.sids.length); });
    var rs = gs.map(function (g) { return A.count(q, cur.key, g.sids); }), cats = A.cats(q);
    var rows = [['보기'].concat(gs.map(function (g) { return g.label + ' (명)'; }), gs.map(function (g) { return g.label + ' (%)'; }))];
    cats.forEach(function (c, ci) { rows.push([c.label].concat(rs.map(function (r) { return r.c[ci]; }), rs.map(function (r) { return pct(r.c[ci], r.n); }))); });
    rows.push(['답한 사람'].concat(rs.map(function (r) { return r.n; }), rs.map(function () { return ''; })));
    LAB.downloadCsv('비교표_' + cur.ban + '_' + cur.out.no + '모둠_' + gr.label.replace(/[^\w가-힣]+/g, '').slice(0, 12) + '.csv', rows);
  }
  function savePng(el) {
    if (!el) return;
    var vb = el.viewBox.baseVal, k = 2, c = el.cloneNode(true);
    c.setAttribute('width', vb.width * k); c.setAttribute('height', vb.height * k);
    var url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml;charset=utf-8' })), img = new Image();
    img.onload = function () {
      var cv = document.createElement('canvas'); cv.width = vb.width * k; cv.height = vb.height * k;
      var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0); URL.revokeObjectURL(url);
      cv.toBlob(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '설문_' + cur.ban + '_' + cur.out.no + '모둠_' + (el.dataset.name || '그래프') + '.png'; a.click(); });
    };
    img.src = url;
  }

  // ---------- 모든 질문 한눈에 ----------
  A.overviewHtml = function (list) {
    var base = A.sids();
    return '<div class="dc-muted" style="margin-bottom:6px">대상: <b>' + E(A.filterLabel()) + '</b> (위 결과 화면에서 고른 대상) · 줄을 누르면 그 질문으로 가요.</div><div class="ana-scroll"><table class="ana-tb ana-ov"><tr><th>모둠</th><th>질문</th><th>응답</th><th>핵심 결과</th></tr>' +
      list.map(function (it, idx) {
        var q = it.q, s = A.answeredSids(q, it.key, base), core;
        if (!s.length) core = '<span class="dc-muted">응답 없음</span>';
        else if (hideSmall(s.length)) core = '<span class="dc-muted">🔒 5명 미만</span>';
        else if (q.type === 'open') core = '✍️ 답 ' + textsOf(q, it.key, s).length + '개 · ' + LAB.topWords(textsOf(q, it.key, s), 3).map(function (w) { return E(w[0]); }).join(', ');
        else {
          var r = A.count(q, it.key, s), top = 0; r.c.forEach(function (v, i) { if (v > r.c[top]) top = i; });
          core = q.type === 'scale' ? '평균 <b>' + r1(r.mean) + '점</b> · 4점 이상 ' + pct(r.hi, r.n) + '%' : (q.rank ? '1위 ' : '') + E(trunc(r.cats[top].label, 22)) + ' <b>' + pct(r.c[top], r.n) + '%</b>';
        }
        return '<tr data-go="' + idx + '"><td>' + E(LAB.banShort(it.ban)) + ' ' + it.out.no + '</td><td>' + E(trunc(q.q.replace(/\s+/g, ' '), 46)) + '</td><td>' + s.length + '</td><td>' + core + '</td></tr>';
      }).join('') + '</table></div>';
  };
})();

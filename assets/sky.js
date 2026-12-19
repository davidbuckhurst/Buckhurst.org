// The stars behind the front page: the real sky above the visitor's part of the
// world, as it is now, or as it will be at ten tonight if it is daytime. Their
// place is only guessed from their time zone; nothing is asked for or sent.
{
  const nav = document.getElementById('map');
  const canvas = document.createElement('canvas');
  canvas.className = 'sky';
  canvas.setAttribute('aria-hidden', 'true');
  nav.prepend(canvas);

  // Stars down to magnitude 4.7, brightest first, from d3-celestial's catalogue
  // (copyright 2015 Olaf Frohn, BSD licence, github.com/ofrohn/d3-celestial). Seven base-36 digits each: right ascension and declination + 90
  // in tenths of a degree, then (magnitude + 2) x 5.
  const DATA = '0s50kd30qo0ad71nf0uca1p3084a25k0zsa0m011sa0lu0mqb0vw0qgc06s094c0oo0r2c1mm088d2ap0rhe1fu07he0j60tle1jx0lwf1wq0hof0wb0wsg2no0gsg1hb08fg2e811lg1p3084h1690sch0t30gyi0vk0xvi1g6095i2160epi0ml0qri0mo0wyi12f05ni0nd0ooi2k90byj0no0ohj0y00bvj1hr14kj0e712vj24o0fgj1a3166j0tr0hoj1lh12pj0yw08hj21f0d2j0oz11hk1y205uk0rm0tkk10g09tk2d4099k0ak1dtk0ql0k0k13f0mlk08u0vjk1720uik0310k0k26u0hpk1mt0ewk00l0x3k04u0ywk0o50mbk1pv19mk2mn0bzk2190sik0d210ek08m10rk1d90t2l03y15vl1gw0bel0xl0dwl12p08jl1sx0wfl1220cyl1ju149l2cw107l02t14pl22s13bl0n20oxl00n15fl1ky0a5l1up0iql1y50fhl1p90bum1ot0dam19z14om1pg0wjm2ik0rrm21s0e6m01u0d9m1dl13xm1zk0knm2o30wtm0uu0gvm2gs16em13109qm2ek0ygm2o60t8m0co0q5n1x90m2n1m10bvn1at0upn1v20jin0n40k2n1el0axn1f40k5n27d0gpn1rp0men1tl0qsn07z0usn0nl0fjn0oz0zcn1ge0iin05z15qn1lz0u4n1qe0d1n0km0y8n18x0ban1gl05tn20z0eno0ud0epo24g0gqo2ae0ryo1vo0nzo1wc163o18n074o1gw0omo0nb0ndo1jl0eto1pv0kko21v0qao0le0nlo1ws0uzo1zv0t0o1f208po20y13jo1sy0dko0mt0j8o1xj0xso01s03jo1x60h6o24y0hyo00x0t8o0xv0i9o1uc07eo0g90xvo20l09lo2120b5o0ft0vpo1ib0s2o2is0kjo08907wo2aa11jo0ql0v9o1rt05xo2ky089o0ce0dto27u0j6o0v20rbo1hw0zno1ul0hro0gj104o1w50hwo2hp0ngo0cu13vp14s06xp2mo0xep0sh0ayp1g30kfp2k20oxp0gj0l9p0ng0uvp14p0vmp23f0gkp1jh0ikp2250dvp27k0svp0900yqp1ai11dp1ry18yp1ya0egp2j90emp0fh12ap0qf0gnp0te0iep1ep0iqp0kz116p1h8063p1ok0znp29b0wsp2ct0kwp0s20vzp17810jp28117tp2480esq1160qnq1940kiq1cb07iq2dy0bvq0od0f2q11g12cq1yr09gq1zw0vwq1qg0dbq12z0ykq13o096q1zw0z8q0rm0d0q13s13dq1zg179q2660hiq0la10gq1pa06yq0k50qyq0l80isq1yo0rmq22b0eqq2ge0xeq2qk1akq1rz0dqq1vy0npq24h0o7q2hi18mq0sc07tq2c40osq0v70czq1ms0hlq1qs0hzq2730y3q0fs04eq02q0xlq20d0i2q2nh0kmq0lq0kiq16m05kq1s815eq0j109qq17w07vq0q10v9r20l09cr04l0c1r0cv0zsr1f314ur1zo0d0r22y0mar27n0hbr0ho07nr1au0tar0wl0i3r07y16pr0mj0ocr0s50slr0zg15vr28y0pvr1s30clr10l0qsr1kl0our0na0rrr16v07zr1hv0pyr2kf156r0io0tfr0650czr0gq0shr1lm0dfr1rd0ajr2eh166r2mk0s0r07v0x8r1uo0ecr2220wpr2eg06mr12908mr16u0vir27m0nnr16v10xr03f152r04r0m6r0x40aar1rl0y9r0bc0pwr1lm0d7r1660tor1xn0ztr0780klr0ta0h9r1b40y7r1qn108r24v0c8r2n10arr0sh0fzs0uk0v4s2n417es2b90ufs2n50vus0fi0mas14d0rrs15g09us26h0yas2700j5s2kd0qqs0io0ucs0yh0rks1c50g5s1ty0o2s21g0kqs0hx0fms0o30kws1np0c7s24h197s2by06ms01d0mks09h0aps1b60kws1yb0egs0w90vss11r124s1ok0xgs1s10exs0uf0tls2cl0ljs06t12is0m20n4s0nx0iss1dd0pis1fh088s05u0mqs0so0ygs1050abs13n0drs1t30h7s210085s0bt0wls0e80ris16e0lks1ic055s220071s06d0t9s0fx0vps0wb0egs1yg0d8s2nz10rs1d006hs2dy0t2s0i10tcs13p16js1tp0tas23h0b3s2lo0p0s1sg0x3s1t70gqs1mn16ws2f508rs0k80qks10d0fss2ag0u5s2oi0j4s02k13zs0820aos0l010fs14n07ns1d112as2ia0kds0dv0iys22u0x4s2p10pxs0kg0pot0or0l2t0wt0dqt1u10q9t23i0rot2b00qst0es0mdt0fm0vpt0oz143t2fu117t0ee0rpt1pk0pjt22k14tt2ie03it2nc0mwt07r0m5t1w70uct2gj0zkt11s0bxt2260prt0n607nt0oe0j7t0r00n2t27i0izt29813dt2lu12zt0bv14jt0fn10ut0i90tvt0nj0oat0z406nt1060c2t1y408mt2e30tft2hd0ist2k60w1t0ts05ft0uy0wqt15115et19e08nt1p70stt2en0mdt0d611ht19d0yit1b30xrt0dc0gyt0vv0hkt1sx0rxt28d13ut2ca11zt0j50git17m08pt1th0wbt2qg11xt08h0pst12t0z8t1c1189t1wt0pkt21l11st17h0kct1m80dbt1po032t0fk070t0fl0xzt0in0tgt116086t17y0rlt1890bmt1g904zt23j0x0t23y0j5t2ai18jt0hn0d9t0o40att0qj0fqt16p0dbt1gc18et1gm0bjt1uf0tdt24n0v2t25g0mqt03y0zpt0jb0l1t0n00f5t1vr07bt1x0033t22r0zdt2l60omt0fp0vst10j0c8t1m90ckt1pc0nft1ug0gwt2at0pat00o0cbt07w0udt1560w8t1rc0bht2ok0cgt0c90mjt0sr0iat12i0pnt1fe0ott2b30yrt14a0opu1bb09vu1kc0e2u0gw0qou0z40nxu1fy0b2u1qv0bxu1sz0kwu1w111vu1yv0xlu28o0k2u2gm0qgu01u0cvu06c0bdu0c413ou0j70o2u0w304uu1af08mu1v50j9u2320ptu04r09ou0w10mcu0w80gyu10g0u2u2fb10gu08l194u0rk0jnu0ha129u0oy0d4u11k10mu12a07pu28r0cnu28u0dqu2cf129u2pf0jfu0ic0fku0of0zvu0uc064u1040f7u1et0agu1u10fou2bd04ru2lp0cxu2mw0vku0gl0yyu2hv11ou08c0j5u0q10n9u17d04gu1jx14au2p208uu11o06ku1bi0rxu1vi0jlu077133u0ju0o3u0tg0uqu0u70hku1p90eiu1ut15au1w20b2u260056u2dd0xgu10u0hbu1el0i5u2750t7u27a0nfu09j0yeu0l315su10l0x0u1hs094u23e0ppu2dn0s5u2ry0qxu0hi0n4u1d10qtu1o313fu2m40ozu0d512su0ym03nu10f0d6u1bb0qou1lm0teu1nr0ehu1oz0bau2n40l8u0kl0sru0vo0whu1bk0k3u1f8064u1fa078u1pd0f8u1yt0a8u1ng0ncu1r40cfu1rq08ou2lp158u03a0vru09u05xu0b30p3u0co0igu0sr0lou13w08ku19t0jxu26u117u2fx0k8u2h10uiu0ne0rlu1tw0u1u06q10iu0be12ou0wl0c4u2500bdu27v0e3u0b60dxv0tf0kov0zy0d2v1530kwv185036v1d2080v1t206lv27u0ehv2nw0acv0b3061v0hp12gv0p60rov1ed0rfv2b00ddv2ey0hjv2lq0cvv0mi0muv0r00umv1u90kdv2ej0hzv2mv02ev2qm0qkv0en0slv0fq0vnv0zy0qlv1eh072v1ss0xqv1ui0whv2im0w4v2ks0zhv0u00ovv20h0zbv2qn11bv0pa0vhv0v70xuv1uz0luv20o0iav02a16hv0fy0eyv2ku0muv1n80m5v1nh11tv1x70f7v2kq14uv2mi0hiv1lm0ffv2660upv0mz0qnv0x40inv17m0z7v1x110sv2mx0sev2nk0fzv0ej15nv0if0v7v1xv1bsv2de16iv2hc06uv0bu0znv0fr0ikv0wv0bnv1v40esv1wk0jvv24g18tv26a0npv26n07qv26s0z9v2ei0xjv2gq0zyv2ou0ncv01e06zv0w60x1v1j00wrv1lc0fuv1mg0pfv1va11hv1xo03hv27m0epv2ij15cv2ir12pv04s1czv0a70brv0be0l5v1fa02zv1gc10iv1wu0fdv21q0lfv2oy0mhv05905vv0h4130v0j50ruv0j810hv0lh0mkv0yx110v1hq0duv1o91a1v2io15zv04u124v07b0rkv0dw0d1v0eu0j0v0hs0apv0kf17fv11e0sbv21d0eav2340v0v2jx16yv04d0r7v0bg0rtv0hr0rhv0jb0shv0jm0vev1in0b5v1rs0bpv28s0ckv2el0thv2ps0qsv0ii0vcv1431blv17k0gdv20q0gpv2c914qv2h20kcv2kd0y8v2ob0cxv0f20p4v0m70lcv18e09kv1di0flv1tk1amv1wu0kev2k40l5v2lv0g1v2qh111v0430guw0aa0rdw0fn0vtw0fv0ekw0ig0tzw0p011rw10c0pyw19j0vvw1ce0osw1da07aw1g80kiw1nr09cw2ck0ljw10608ew1o701rw1s70zew1v70j7w2e00opw0f112ew0jh0jjw0n30u6w0q20x7w10k0l9w13p0vew1e807fw1iv0tvw1ls0fuw1px0cww20a0lgw0v40rhw1hp0bfw1o50cew1zw0hmw23l07bw24e0z1w02k0ydw02o0x5w04y14bw0ny06rw0r80iiw0ys03hw12n091w1420baw1mg0ccw1t50d6w20o0q5w2640zgw26a0u2w2il0tuw2lq129w0db0uhw0k70rhw0rf0aaw0sz158w0xw05yw10p0qmw1fv0wvw1rr0gnw2131d2w24m07xw28b0zlw2im0fuw02707iw030091w0980rgw0em12cw0h00v5w0kc0nhw0lr0lfw0ou0f7w0sw0k9w0xx0o6w1mr0dkw29q0onw0050ncw0q50f9w0uh0i2w19u0daw23m0usw2bb0f7w1iv0nhw2by1alw2pn0jaw2q40eiw07w0c5w0fy177w0n90rnw0om0unw0qn0qaw0xi0pnw1680rsw1qp0plw1yf0ruw20b0j5w29y0u0w2a10tvw2gw0a6w03z0viw0wi0htw0xz0jow26y06cw2jj09qw0sh0a4w0ty0xew1ny0e1w20z0w9w22w0xew2gr0ypw2oe19yw2p30mgw2p50fzw0pj0t4w0rn0jyw0u40cmw0u60how0yb0dtw1a00umw1pu0h8w1tq0r2w2340pdw2lb13iw2pl0viw0fp0lnw0hq0mvw0kn13yw2840zvw2bj0hbw2d00xyw2ed0t7w2en0nmw0110jrw03e0r4w0ht08jw0jh0ddw0qd15ew0vj0itw0y40e0w0ym0etw1om0azw2960vvw0720qjw0br0g0w0lp0lpw0pu0syw1010pxw11i0djw185090w18u02nw1b00nzw1ww0j1w28919ew29j0r2w0ad17qw0ga0o6w0lr0ptw12413cw1an0iow1ek0axw1wk0bsw2nb0fvw0bh0juw0dx0x2w0kq0phw0qy0fyw0ra0r1w0x80bcw11v04uw1380waw13x13hw1de0cgw1or0x9w1qb0ntw2gi0rsw2k30e1w03412fw0gq07qw0ii0tcw0sc0pow1680oww1s408jw1wc0jgw2o40q2w2ob0ifw08h18pw0j00gqw0s20sow0u10c0w0wu0e7w1670ysw1p60tkw29p12yw2g00i2w2ik0wzw2qr0piw2qt0kzw00006sw0nk0q5w0ob09ew10l098w17409gw1d60umw1lg0tvw2cf0wqw2g60luw2hi0iyw2k90fuw2kn101w2mh11bw01a0z8x04z0xdx0o90zwx13j0f0x14807zx1te0uhx2bj17vx2ee0alx2i30jlx2lk06yx2rm14zx0bo0x4x1jr082x1ju073x1no0lax1qt0whx23s0c8x28o0kkx2eh150x2hl0vkx2ls10zx02707ix03h10fx0p00o5x0vr0fax1na13ex20p0nlx2250hax2en0z5x2op12qx0m30yax0rg0imx13q0oox13w0z4x13w18ex1pw0ubx1rd0jix1s40erx2b40hgx2oc0rmx2pv0skx0090k7x0el15dx0l50f5x0t61aex0v80scx154141x1t00cix1w40iax23k0h3x2if18tx2l511xx2ld12rx0bx0yrx0gl07yx0oj0wox11y0zpx1aw0vfx1o50cgx21b0c3x2ey0wjx2fz128x0f30dtx1wg0swx1wg0iix21r191x26t0vax27r0drx2aw0vpx0na0nox1530c3x18p086x1j108dx1lr16zx1vj0h9x21h0mrx2pa0vlx02v0c7x0fh0enx0g018tx0mp0pvx10516vx13j0o8x17109qx1aq089x1ty0w9x1u80hzx263100x29q0i3x2r80h7x0hy12zx1610ldx19m0epx1ph0tqx1s90e9x1u610tx28m179x00d0nfx0170zrx07w0pwx0da100x0v112ox0xc0jwx1sv0m7x2dp0ytx03y15gx0go0icx0l20v0x0n20mzx1220htx1a70r1x1aa07ox1c909xx1h809bx1ht08lx1wm0mox2310nzx25c0d9x26x0q6x0cg0uxx0w70h4x0wv0b8x10d0n0x12l0emx1gs0dwx1l0147x1qc17bx1u10hux1ux08yx25607px26k15ix2ru0vzx0g80i6x0kh0rux0pa0ulx1lf0aqx1t80z6x1td0clx1y50m0x2020zdx23i0rfx2900p3x2ds0t3x2m913bx2o412xx0bd0wpx0j10t4x0l50tax0ol07hx0ug0etx0vb0gex0vm0h4x17l090x1e20qux1uw0bcx04z0uux07m0m1x0ru0rrx0sv0jfx0ub0h9x10c0uzx11w05fx19f110x1gq0msx1gy0bgx1t90fgx23d0gsx2490hix24n0mjx2bf0wqx0540vux0ej12rx0hp109x0je0tfx0pf0kvx0y70twx12916nx2300tox2510kyx263101x29f18dx2fl0g1x06j15gx07z068x08n0gvx0cf101x1190adx1460qax15p0r8x18d0xwx1ke0n9x1kk12mx1w3035x29w0xex2i40mtx2mp0jsx0ij0t3x0m6105x0vu0hyx0wj0bxx0xf0omx18d08kx1h6082x2if138x2jw098x2qa0d6x0m90j4y1ce0may1cn0fdy1yf0d8y25y0mhy2b20hpy2g80rty2ng1cfy2q50j7y';
  const stars = [];
  for (let i = 0; i < DATA.length; i += 7) {
    stars.push([
      parseInt(DATA.slice(i, i + 3), 36) / 10, parseInt(DATA.slice(i + 3, i + 6), 36) / 10 - 90,
      parseInt(DATA[i + 6], 36) / 5 - 2,
    ]);
  }

  // A rough latitude for the time zone; its offset from UTC gives the longitude.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const south = /Sao_Paulo|Buenos|Argentina|Santiago|Montevideo|Asuncion|Johannesburg|Maputo|Harare|Windhoek|Gaborone/;
  const near = /Bogota|Lima|Guayaquil|Caracas|Manaus|Panama|Singapore|Jakarta|Kuala|Nairobi|Lagos|Accra|Kinshasa|Luanda|Colombo/;
  const latitude = south.test(zone) ? -29 : near.test(zone) ? 2
    : /^Europe/.test(zone) ? 51 : /^Australia/.test(zone) ? -33 : /Auckland/.test(zone) ? -39
    : /^Africa/.test(zone) ? 15 : /^Asia/.test(zone) ? 32 : /^America/.test(zone) ? 39 : 45;
  const year = new Date().getFullYear();
  // The larger offset of the two is standard time, whichever half of the world it is.
  const west = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
  const longitude = -west / 4;

  const rad = Math.PI / 180;
  const draw = () => {
    const when = new Date(), hour = when.getHours();
    if (hour >= 6 && hour < 18) when.setHours(22, 0, 0, 0);
    // Sidereal time: which part of the sky is due south, in degrees.
    const sidereal = 280.46062 + 360.98564737 * (when / 864e5 - 10957.5) + longitude;
    const w = nav.clientWidth, h = nav.clientHeight, scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#fff';
    const far = Math.hypot(w, h) / 2, sin = Math.sin(latitude * rad), cos = Math.cos(latitude * rad);
    for (const [ra, dec, mag] of stars) {
      const turn = (sidereal - ra) * rad, d = dec * rad;
      // Straight up is the middle of the screen, south is down and east is left.
      const up = sin * Math.sin(d) + cos * Math.cos(d) * Math.cos(turn);
      if (up <= 0) continue;
      const westward = Math.cos(d) * Math.sin(turn);
      const southward = sin * Math.cos(d) * Math.cos(turn) - cos * Math.sin(d);
      const x = w / 2 + westward / (1 + up) * far, y = h / 2 + southward / (1 + up) * far;
      const bright = Math.max(0, Math.min(1, (5 - mag) / 5.5));
      ctx.globalAlpha = 0.16 + 0.5 * bright;
      ctx.beginPath();
      ctx.arc(x, y, 0.55 + 1.35 * bright ** 1.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  };
  draw();
  addEventListener('resize', draw);
  setInterval(draw, 60000);
}

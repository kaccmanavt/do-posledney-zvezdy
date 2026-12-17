"use strict";

(() => {
  const {places, records, years, radius} = window.NIGHT_DATA;
  const {stars} = window.ORION_DATA;
  const all = records.map(([id, place, date, time, mag]) => ({id, place, date, time, mag}));
  const placeByKey = new Map(places.map(place => [place.key, place]));
  const byId = new Map(all.map(record => [record.id, record]));
  const query = new URLSearchParams(location.search);
  const levels = [1, 2, 3, 4, 5, 6, 7];
  const colors = ["#504666", "#67547e", "#836b99", "#a387b6", "#c1a8ca", "#e0c3ce", "#f7d8b8"];
  const firstPlace = "tokyo";
  const secondPlace = "flagstaff";
  const preferred = ["328721", "329085"];
  const formatDate = new Intl.DateTimeFormat("ru", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
  const formatNumber = new Intl.NumberFormat("ru", {maximumFractionDigits: 1});
  const plurals = new Intl.PluralRules("ru");

  const $ = selector => document.querySelector(selector);
  const name = key => placeByKey.get(key).name;
  const date = record => formatDate.format(new Date(record.date + "T12:00:00Z")).replace(/\sг\.$/, "");
  const magnitude = value => value === null ? "—" : formatNumber.format(value) + "ᵐ";
  const percent = value => formatNumber.format(value) + "%";
  const starCount = threshold => stars.filter(star => star[3] <= threshold).length;

  function quantity(number, one, few, many) {
    const category = plurals.select(number);
    return formatNumber.format(number) + " " + (category === "one" ? one : category === "few" ? few : many);
  }

  const recordsLabel = number => quantity(number, "запись", "записи", "записей");
  const starsLabel = number => quantity(number, "звезда", "звезды", "звёзд");

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function href(page, state) {
    return "./" + page + ".html?" + new URLSearchParams(state).toString();
  }

  function preferredNight(side) {
    const place = side === 0 ? firstPlace : secondPlace;
    return byId.get(preferred[side]) || observations(place).at(-1);
  }

  function observations(place, year = "") {
    return all.filter(record => record.place === place && (!year || record.date.slice(0, 4) === year));
  }

  function summary(list) {
    const counts = Array(7).fill(0);
    for (const record of list) counts[record.mag - 1]++;
    const values = list.map(record => record.mag).sort((a, b) => a - b);
    const length = values.length;
    const middle = Math.floor(length / 2);
    const median = length ? (values[middle] + values[Math.floor((length - 1) / 2)]) / 2 : null;
    return {
      n: length,
      counts,
      median,
      shares: counts.map(count => length ? 100 * count / length : 0),
    };
  }

  function placeSelect(selector, fallback, key) {
    const select = $(selector);
    for (const place of places) select.add(new Option(place.name, place.key));
    select.value = placeByKey.has(query.get(key)) ? query.get(key) : fallback;
    return select;
  }

  function nightExamples(place) {
    const byMagnitude = new Map();
    for (const record of observations(place)) byMagnitude.set(record.mag, record);
    return Array.from(byMagnitude.values()).sort((a, b) => a.mag - b.mag);
  }

  function nightSelect(selector, record) {
    const select = $(selector);
    for (const place of places) {
      const group = el("optgroup");
      group.label = place.name;
      const examples = nightExamples(place.key);
      const extras = [preferredNight(0), preferredNight(1), record];
      for (const item of extras) {
        if (item.place === place.key && !examples.some(example => example.id === item.id)) examples.push(item);
      }
      examples.sort((a, b) => a.mag - b.mag || b.date.localeCompare(a.date));
      for (const item of examples) {
        group.append(new Option(place.name + " · " + magnitude(item.mag) + " · " + date(item) + ", " + item.time, item.id));
      }
      select.append(group);
    }
    select.value = record.id;
    return select;
  }

  function home() {
    const featured = preferredNight(1);
    const map = $("#hero-sky");
    window.createOrionMap(map)({hero: true, guides: true, right: featured.mag});
    map.setAttribute("aria-label", "Поле Ориона при пороге " + magnitude(featured.mag));
    $("#hero-caption").textContent = name(featured.place) + " · " + date(featured) + " · " + magnitude(featured.mag);
    $("#home-count").textContent = recordsLabel(all.length) + " · ясные ночи января–марта";
  }

  function sky() {
    const a = nightSelect("#left-night", byId.get(query.get("left")) || preferredNight(0));
    const b = nightSelect("#right-night", byId.get(query.get("right")) || preferredNight(1));
    const slider = $("#slider");
    const guides = $("#show-guides");
    const panel = $("#sky-panel");
    const map = $("#split-sky");
    const draw = window.createOrionMap(map);

    function render() {
      const left = byId.get(a.value);
      const right = byId.get(b.value);
      panel.style.setProperty("--split", slider.value + "%");
      slider.setAttribute("aria-valuetext", slider.value + "% поля слева");
      $("#left-mag").textContent = magnitude(left.mag);
      $("#right-mag").textContent = magnitude(right.mag);
      $("#left-field").textContent = starsLabel(starCount(left.mag)) + " в поле";
      $("#right-field").textContent = starsLabel(starCount(right.mag)) + " в поле";
      const narrative = name(left.place) + ", " + date(left) + ", " + magnitude(left.mag) + ", " + starsLabel(starCount(left.mag))
        + " в поле слева. " + name(right.place) + ", " + date(right) + ", " + magnitude(right.mag)
        + ", " + starsLabel(starCount(right.mag)) + " в поле справа.";
      map.setAttribute("aria-label", narrative);
      $("#to-places").href = href("places", {a: left.place, b: right.place});
      draw({left: left.mag, right: right.mag, fraction: Number(slider.value) / 100, guides: guides.checked});
    }

    let pending = false;
    slider.addEventListener("input", () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; render(); });
    });
    for (const control of [a, b, guides]) control.addEventListener("change", render);
    render();
  }

  function peerNight(place, year) {
    const entries = observations(place, year);
    const list = entries.length ? entries : observations(place);
    const middle = summary(list).median;
    return list.reduce((best, record) => Math.abs(record.mag - middle) <= Math.abs(best.mag - middle) ? record : best);
  }

  function placesPage() {
    const a = placeSelect("#first-place", firstPlace, "a");
    const b = placeSelect("#second-place", secondPlace, "b");
    const year = $("#period");
    year.add(new Option("Все сезоны", ""));
    for (const value of years) year.add(new Option(String(value), String(value)));
    if (years.includes(Number(query.get("year")))) year.value = query.get("year");

    const holder = $("#bar-rows");
    const selected = $("#night-link");
    const live = $("#night-detail");
    selected.setAttribute("aria-live", "polite");

    function choose(button, list, target, side, count, share) {
      const record = list.filter(entry => entry.mag === target).at(-1);
      const other = peerNight(side === 0 ? b.value : a.value, year.value);
      for (const bar of holder.querySelectorAll("button")) bar.setAttribute("aria-pressed", bar === button);
      selected.hidden = false;
      live.textContent = name(record.place) + " · " + recordsLabel(count) + " · " + percent(share) + " · пример " + date(record);
      const pair = side === 0 ? {left: record.id, right: other.id} : {left: other.id, right: record.id};
      $("#open-night").href = href("sky", pair);
    }

    function measure(selector, place, stats) {
      $(selector).replaceChildren(el("strong", "", name(place)), el("small", "", stats.n
        ? recordsLabel(stats.n) + " · медиана " + magnitude(stats.median)
        : "В выборке нет записей"));
    }

    function render() {
      const lists = [observations(a.value, year.value), observations(b.value, year.value)];
      const stats = lists.map(summary);
      measure("#place-a-stats", a.value, stats[0]);
      measure("#place-b-stats", b.value, stats[1]);
      selected.hidden = true;
      $("#to-years").href = href("years", {a: a.value, b: b.value, year: year.value});
      const max = Math.min(100, Math.max(25, Math.ceil(Math.max(...stats.flatMap(item => item.shares)) / 25) * 25));

      function bar(side, mag) {
        const area = el("div", "bar-area " + (side === 0 ? "left warm" : "right cool"));
        const count = stats[side].counts[mag - 1];
        const share = stats[side].shares[mag - 1];
        if (!count) {
          area.append(el("span", "no-bar", "0"));
          return area;
        }
        const button = el("button", "bar");
        button.type = "button";
        button.style.width = 100 * share / max + "%";
        const label = name(side === 0 ? a.value : b.value) + " · " + magnitude(mag) + " · " + recordsLabel(count) + " · " + percent(share);
        button.title = label;
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => choose(button, lists[side], mag, side, count, share));
        area.append(button);
        return area;
      }

      const rows = levels.map(mag => {
        const row = el("div", "bar-row");
        row.append(bar(0, mag), el("span", "magnitude", magnitude(mag)), bar(1, mag));
        return row;
      });
      holder.replaceChildren(...rows);
      const ticks = Array.from({length: 5}, (_, index) => percent(index * max / 4));
      const leftTicks = el("div");
      const rightTicks = el("div");
      leftTicks.append(...ticks.slice().reverse().map(tick => el("span", "", tick)));
      rightTicks.append(...ticks.map(tick => el("span", "", tick)));
      $("#bar-axis").replaceChildren(leftTicks, el("span"), rightTicks);
    }

    for (const control of [a, b, year]) control.addEventListener("change", render);
    render();
  }

  function yearsPage() {
    const a = placeSelect("#first-place", firstPlace, "a");
    const b = placeSelect("#second-place", secondPlace, "b");
    const rows = $("#year-rows");
    let activeYear = years.includes(Number(query.get("year"))) ? Number(query.get("year")) : years.at(-1);
    let activeSide = 0;
    for (const mag of levels) {
      const entry = el("li", "step", magnitude(mag));
      entry.style.setProperty("--step", colors[mag - 1]);
      entry.style.setProperty("--label", mag <= 3 ? "#fff4fb" : "#16101e");
      $("#spectrum").append(entry);
    }

    function show(year, side, stats) {
      activeYear = year;
      activeSide = side;
      for (const button of rows.querySelectorAll(".year-choice:not(:disabled)")) {
        button.setAttribute("aria-pressed", Number(button.dataset.year) === year && Number(button.dataset.side) === side);
      }
      const place = side === 0 ? a.value : b.value;
      $("#year-detail").textContent = name(place) + " · " + year
        + (stats.n ? " · записей " + stats.n + " · медиана " + magnitude(stats.median) : " · записей в выборке нет");
      $("#open-year").href = href("places", {a: a.value, b: b.value, year});
    }

    function render() {
      $("#year-name-a").textContent = name(a.value);
      $("#year-name-b").textContent = name(b.value);
      const statsByYear = new Map();
      const contents = years.map(year => {
        const row = el("div", "year-row");
        row.append(el("span", "", year));
        const values = [a.value, b.value].map(place => summary(observations(place, String(year))));
        statsByYear.set(year, values);
        values.forEach((stats, side) => {
          const button = el("button", "year-choice");
          button.type = "button";
          button.dataset.year = year;
          button.dataset.side = side;
          button.disabled = !stats.n;
          const ribbon = el("span", stats.n ? "ribbon" : "empty-ribbon");
          ribbon.setAttribute("aria-hidden", "true");
          for (const mag of levels) {
            if (!stats.counts[mag - 1]) continue;
            const step = el("span", "step");
            step.style.background = colors[mag - 1];
            step.style.width = stats.shares[mag - 1] + "%";
            step.title = magnitude(mag) + " · " + stats.counts[mag - 1] + " · " + percent(stats.shares[mag - 1]);
            ribbon.append(step);
          }
          button.setAttribute("aria-label", name(side === 0 ? a.value : b.value) + " · " + year + " · записей " + stats.n
            + (stats.n ? " · пороги: " + stats.counts.map((count, index) => magnitude(index + 1) + " — " + count).join(", ") : ""));
          if (stats.n) button.addEventListener("click", () => show(year, side, stats));
          button.append(ribbon, el("small", "", stats.n || "—"));
          row.append(button);
        });
        return row;
      });

      rows.replaceChildren(...contents);
      const limits = statsByYear.get(activeYear);
      if (!limits[activeSide].n && limits[1 - activeSide].n) activeSide = 1 - activeSide;
      show(activeYear, activeSide, limits[activeSide]);
    }

    for (const control of [a, b]) control.addEventListener("change", render);
    render();
  }

  function methods() {
    $("#method-count").textContent = "После отбора осталось " + all.length + " записей. В выгрузке указаны публичный ID, район,"
      + " местная дата и время наблюдения и оценка порога.";
    $("#catalog-count").textContent = "Поле шириной 45° и высотой 45° содержит " + stars.length + " звёзд каталога до 7ᵐ.";
    const tokyo = observations(firstPlace);
    const flagstaff = observations(secondPlace);
    const faint = group => group.filter(record => record.mag >= 5).length;
    const faintTokyo = faint(tokyo);
    const faintFlagstaff = faint(flagstaff);
    const left = preferredNight(0);
    const right = preferredNight(1);
    $("#findings").append(
      el("p", "", "У " + faintFlagstaff + " из " + flagstaff.length + " записей в районе Флагстаффа порог был не ниже 5ᵐ. "
        + "В районе Токио таких записей " + faintTokyo + " из " + tokyo.length + ". Медианы составили "
        + magnitude(summary(flagstaff).median) + " и " + magnitude(summary(tokyo).median) + " соответственно."),
      el("p", "", "В двух ночах с первого экрана пороги " + magnitude(left.mag) + " и " + magnitude(right.mag)
        + ". Им соответствуют " + starCount(left.mag) + " и " + starCount(right.mag) + " звёзд в выбранном поле каталога."),
      el("p", "", "В выборке " + tokyo.filter(record => record.date.startsWith("2025")).length
        + " записей из района Токио за 2025 год и " + tokyo.filter(record => record.date.startsWith("2022")).length
        + " за 2022-й. Это различие в охвате видно на годовых полосках.")
    );
  }

  const pages = {index: home, sky, places: placesPage, years: yearsPage, data: methods};
  pages[document.documentElement.dataset.page]();
})();

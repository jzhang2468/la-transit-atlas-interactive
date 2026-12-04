'use strict';
(() => {
  const periods = ['am', 'mid', 'pm'];
  const days = [
    { key: 'fri', short: 'Fri', name: 'Friday' },
    { key: 'sat', short: 'Sat', name: 'Saturday' }
  ];
  const dateFormat = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });
  const archiveDateFormat = new Intl.DateTimeFormat('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function windowButton(key, period, count, context) {
    const button = element('button', 'service-plate-window');
    button.type = 'button';
    button.dataset.serviceWindow = key;
    button.setAttribute('aria-pressed', String(key === context.activeKey));
    button.setAttribute('aria-label',
      `Show ${dateFormat.format(new Date(period.date))}, ${period.time}. ${period.tracts_at_least_50pct} of ${count} tracts have at least half their area covered.`
    );
    const img = element('img');
    img.src = `plates/service/${key}.png`;
    img.alt = '';
    img.width = 503;
    img.height = 444;
    img.loading = 'lazy';
    img.decoding = 'async';
    const detail = element('span', 'service-plate-window-detail');
    detail.append(
      element('strong', '', period.window),
      element('span', '', period.time),
      element('span', 'service-plate-count', `${period.tracts_at_least_50pct} of ${count} tracts`)
    );
    button.append(img, detail);
    button.addEventListener('click', () => context.select(key));
    return button;
  }

  function legend(classes) {
    const list = element('ul', 'service-plate-legend');
    list.setAttribute('aria-label', 'Percentage of tract area near qualifying Metro bus stops');
    for (const { label, color } of classes) {
      const item = element('li');
      const swatch = element('span', 'service-plate-swatch');
      swatch.style.setProperty('--service-swatch', color);
      swatch.setAttribute('aria-hidden', 'true');
      item.append(swatch, element('span', '', label));
      list.append(item);
    }
    return list;
  }

  function gapChart(meta) {
    const { exampleStop, gap_cutoff_minutes: cutoff } = meta;
    const maxGap = Math.ceil(Math.max(...Object.values(meta.periods).map(period => period.max_gap_minutes)) / 10) * 10;
    const figure = element('figure', 'service-plate-chart');
    figure.style.setProperty('--service-cutoff', `${cutoff / maxGap * 100}%`);
    const caption = element('figcaption');
    caption.append(
      element('h3', '', 'Scheduled gaps at one stop'),
      element('p', '', `Metro ${exampleStop.route} ${exampleStop.direction} · ${exampleStop.name}`),
      element('p', 'service-plate-muted', `Stop ${exampleStop.stopId} · Longest scheduled gap intersecting each window`)
    );
    figure.append(caption);

    const axis = element('div', 'service-plate-chart-axis');
    axis.setAttribute('aria-hidden', 'true');
    for (let tick = 0; tick <= maxGap; tick += 10) {
      const tickLabel = element('span', '', tick === maxGap ? `${tick} min` : tick);
      tickLabel.style.left = `${tick / maxGap * 100}%`;
      axis.append(tickLabel);
    }
    figure.append(axis);
    for (const window of periods) {
      const group = element('section', 'service-plate-chart-group');
      group.append(element('h4', '', meta.periods[`fri_${window}`].window));
      for (const day of days) {
        const gap = meta.periods[`${day.key}_${window}`].max_gap_minutes;
        const row = element('div', `service-plate-chart-row service-plate-chart-row--${day.key}`);
        const dayLabel = element('abbr', '', day.short);
        dayLabel.title = day.name;
        const track = element('div', 'service-plate-track');
        track.setAttribute('aria-hidden', 'true');
        const bar = element('span', 'service-plate-bar');
        bar.style.width = `${gap / maxGap * 100}%`;
        track.append(bar);
        row.append(dayLabel, track, element('strong', '', `${gap} min`));
        group.append(row);
      }
      figure.append(group);
    }
    figure.append(element('p', 'service-plate-cutoff-note', `The dashed line marks the ${cutoff}-minute coverage cutoff.`));
    return figure;
  }

  function render(root, context) {
    const { serviceMeta: meta, coverageClasses } = window.ATLAS_PRINT_SERVICE;
    const plate = element('section', 'service-plate');
    plate.append(element('p', 'service-plate-deck',
      `Scheduled Metro buses in the ${meta.cohort_tracts} high-rent-burden tracts below the original rail-coverage threshold. All six maps share one extent and scale. Choose one to open that window on the interactive map.`
    ));
    const content = element('div', 'service-plate-content');
    const windows = element('div', 'service-plate-windows');
    for (const day of days) {
      const comparison = element('section', 'service-plate-day');
      comparison.append(element('h3', '', dateFormat.format(new Date(meta.periods[`${day.key}_am`].date))));
      const grid = element('div', 'service-plate-grid');
      for (const period of periods) {
        const key = `${day.key}_${period}`;
        grid.append(windowButton(key, meta.periods[key], meta.cohort_tracts, context));
      }
      comparison.append(grid);
      windows.append(comparison);
    }
    const mapKey = element('div', 'service-plate-key');
    mapKey.append(
      element('p', '', `Share of tract area within ${meta.buffer_meters} m of qualifying Metro bus stops`),
      legend(coverageClasses),
      element('p', 'service-plate-muted', 'A filled dot marks a qualifying pickup, an open circle marks the headway example, and the outline traces the city boundary.')
    );
    windows.append(mapKey);
    content.append(windows, gapChart(meta));
    plate.append(content, element('p', 'service-plate-source',
      `All times Pacific. A stop qualifies when at least one route and direction brackets the window and has no scheduled gap over ${meta.gap_cutoff_minutes} minutes. The map counts tracts with at least half their area within straight-line ${meta.buffer_meters} m buffers of qualifying stops. LA Metro GTFS archive, ${archiveDateFormat.format(new Date(meta.feedArchive))}.`
    ));
    root.append(plate);
  }

  window.ATLAS_SERVICE_PLATE = { render };
})();

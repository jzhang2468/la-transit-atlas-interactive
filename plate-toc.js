'use strict';
(() => {
  const mapImages = {
    west: [1140, 811],
    east: [1140, 811],
    bonnie: [680, 238],
    centralave: [680, 238]
  };

  function element(tag, className, copy) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (copy !== undefined) node.textContent = copy;
    return node;
  }

  function mapButton(view, title, detail, extra, context) {
    const button = element('button', 'toc-plate-map');
    button.type = 'button';
    button.dataset.tocView = view;
    button.setAttribute('aria-label', title + '. ' + detail + '. Open the interactive map');
    if (context.activeKey === view) button.setAttribute('aria-current', 'true');
    const heading = element('span', 'toc-plate-map-heading');
    heading.append(element('strong', '', title), element('span', 'toc-plate-map-detail', detail));
    const preview = element('img', 'toc-plate-map-image');
    preview.src = 'plates/toc/' + view + '.webp';
    preview.alt = '';
    [preview.width, preview.height] = mapImages[view];
    preview.loading = 'lazy';
    preview.decoding = 'async';
    button.append(heading, preview);
    if (extra) button.append(element('span', 'toc-plate-map-foot', extra));
    button.addEventListener('click', () => context.select(view));
    return button;
  }

  function legend(data) {
    const keys = element('ul', 'toc-plate-key');
    keys.setAttribute('aria-label', 'TOC comparison map legend');
    const entries = data.tierColors.map((color, index) => ['tier', 'Tier ' + (index + 1), color]);
    entries.push(
      ['parcel', 'Parcel boundary'],
      ['tract', 'Tract boundary'],
      ['station', 'Rail station'],
      ['featured', 'Case record'],
      ['filing', 'Other located filing']
    );
    for (const [type, label, color] of entries) {
      const item = element('li', 'toc-plate-key-item');
      const swatch = element('i', 'toc-plate-swatch toc-plate-swatch-' + type);
      swatch.setAttribute('aria-hidden', 'true');
      if (color) swatch.style.backgroundColor = color;
      item.append(swatch, element('span', '', label));
      keys.append(item);
    }
    return keys;
  }

  const caseDate = isoDate => new Intl.DateTimeFormat('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  }).format(new Date(isoDate + 'T00:00:00Z'));

  function projectRecord(data, context) {
    const record = data.verifiedFiling.features[0].properties;
    const section = element('section', 'toc-plate-record');
    section.append(
      element('h3', '', 'Verified project record'),
      element('p', 'toc-plate-address', record.address),
      element('p', 'toc-plate-note', record.case_id + ' · Filed ' + caseDate(record.filed_date))
    );

    const facts = [
      ['Proposed homes', String(record.proposed_units)],
      ['Proposed extremely low-income units', String(record.proposed_eli_units)],
      ['Planning decision', record.decision + ' · ' + caseDate(record.decision_date)],
      ['Parcel intersecting the mapped point', record.spatial_match_apn.replace(/^(\d{4})(\d{3})(\d{3})$/, '$1-$2-$3')],
      ['October 2017 Tier at the mapped point', 'Tier ' + record.historical_oct_2017_tier_at_point],
      ['Confirmed filing-date Tier', record.confirmed_filing_tier],
      ['Construction status', 'Unknown']
    ];
    const details = element('dl', 'toc-plate-project-facts');
    for (const [term, value] of facts)
      details.append(element('dt', '', term), element('dd', '', value));
    section.append(details);

    const actions = element('div', 'toc-plate-record-actions');
    if (context.showCase) {
      const show = element('button', 'text-action', 'Locate the verified filing');
      show.type = 'button';
      show.addEventListener('click', () => context.showCase());
      actions.append(show);
    }
    const original = element('a', 'text-action', 'City Planning case record');
    original.href = record.case_url;
    original.target = '_blank';
    original.rel = 'noopener';
    actions.append(original);
    section.append(actions);
    return section;
  }

  function render(root, context) {
    const data = window.ATLAS_PRINT_TOC;
    const plate = element('section', 'toc-plate');
    plate.append(
      element('p', 'toc-plate-note',
        'The two tracts have similar rent burden and rail coverage. Select a map to explore its layers.'),
      element('h3', '', 'Matched tracts at 1:12,000')
    );
    const matched = element('div', 'toc-plate-maps');
    for (const view of ['west', 'east']) {
      const tract = data.matchedTracts[view];
      const title = tract.name + ' · ' + tract.filings + ' mapped ' + (tract.filings === 1 ? 'filing' : 'filings');
      const detail = tract.rent_burden.toFixed(1) + '% rent burden · ' +
        tract.rail_coverage_pct.toFixed(1) + '% rail buffer area';
      matched.append(mapButton(view, title, detail, null, context));
    }
    plate.append(matched, legend(data));
    plate.append(
      element('p', 'toc-plate-note',
        'The Tier overlay is an October 2017 reference. Rail coverage is the share of each tract within 800 m of an end-of-2023 station.'),
      element('h3', '', 'Two located cases just outside the tract line')
    );
    const edges = element('div', 'toc-plate-maps toc-plate-edges');
    for (const feature of data.boundaryCases.features) {
      const record = feature.properties;
      const tract = data.detailTracts.features.find(item => item.properties.view === record.view).properties;
      const title = record.distance_m.toFixed(1) + ' m outside ' + tract.tract.toLowerCase();
      edges.append(mapButton(record.view, title, record.address, record.case_id, context));
    }
    plate.append(
      edges,
      element('p', 'toc-plate-note',
        'These close-ups use a shared print scale of 1:1,700. Distances run from the mapped filing point to the nearest tract edge. The inventory includes 764 located cases and 34 unresolved records.'),
      projectRecord(data, context)
    );
    root.append(plate);
  }

  window.ATLAS_TOC_PLATE = {render};
})();

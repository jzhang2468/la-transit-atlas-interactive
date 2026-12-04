'use strict';
window.ATLAS_CHAPTERS = [
  {
    topic: 'Housing pressure',
    date: 'ACS 2019–2023',
    title: 'Who can afford to live near transit?',
    lede: 'A home can be affordable on paper and still make daily travel expensive. Start with the places where rent takes a large share of income and many renters have no vehicle available.',
    metrics: [['90', 'tracts high on both measures'], ['65', 'also below the rail coverage threshold'], ['94', 'tracts with a severe burden rate of at least 50%']],
    mapTitle: 'Rent Burden and Vehicle Availability',
    mapSubtitle: 'Among 1,099 tracts with both estimates, 90 rank in the top quarter for both rent burden and zero-vehicle share. Of those 90, 65 fall below the rail proximity threshold.',
    layers: [['severe', 'Severe burden'], ['joint', 'Overlap'], ['burden', 'Rent burden'], ['vehicle', 'No vehicle']],
    views: ['city', 'valley', 'central'],
    note: 'Rent burden starts at 30% of income. Severe burden starts at 50%. Both rates use cash-rent households with a computable rent-to-income ratio. Zero-vehicle share uses all renter households. In 94 of the 1,099 tracts, at least half of households in the rent-burden denominator face severe burden.'
  },
  {
    topic: 'Rail proximity',
    date: 'City of Los Angeles · 2019-2023 renter cost burden and the end-of-2023 rail network',
    title: 'Most high-burden tracts fall beyond the rail screen.',
    lede: 'An 800-metre station buffer gives us a consistent citywide test. Of the 275 highest-burden tracts, 235 fall below the half-area threshold.',
    metrics: [['235', 'high burden · below threshold'], ['40', 'high burden · meets threshold']],
    mapTitle: 'Housing Pressure and Rail Proximity',
    mapSubtitle: 'Greater proximity means at least half the tract area lies within 800 m of mapped stations.',
    layers: [['all', 'All tracts'], ['high', 'High burden'], ['near', 'Higher proximity']],
    views: ['city', 'valley', 'central'],
    note: 'The original map measures straight-line proximity across whole tracts.'
  },
  {
    topic: 'Mapping filings',
    date: 'City of Los Angeles · Applications filed September 22, 2017–December 31, 2023',
    title: 'An address can change the map.',
    lede: 'The source inventory has 798 records. City coordinates place 578 of them. Address matching puts another 186 on the map, leaving 34 unresolved.',
    metrics: [['578', 'source coordinates'], ['186', 'located from addresses']],
    mapTitle: 'Mapping TOC Housing Applications Near Rail Transit',
    mapSubtitle: 'Hollow points show address matches. Solid points show source coordinates.',
    layers: [['all', 'All located'], ['official', 'Source coordinates'], ['geocoded', 'Address matched']],
    views: ['city', 'central', 'valley'],
    note: 'Click a mapped point for its filing date, case ID and location source.'
  },
  {
    topic: 'TOC activity',
    date: 'City of Los Angeles · Rail-proximate tracts and recorded applications, September 2017-December 2023',
    title: 'Filings reached some high-burden tracts near rail.',
    lede: 'Among the 40 tracts that meet both original thresholds, 24 contain one or more mapped TOC applications and 16 contain none in this source.',
    metrics: [['24', 'with a mapped filing'], ['16', 'with no mapped filing']],
    mapTitle: 'Recorded TOC Activity in High-Burden Tracts',
    mapSubtitle: 'Application presence in the 40 high-burden tracts that met the rail screen.',
    layers: [['all', 'Both groups'], ['present', 'With filings'], ['none', 'No mapped filings']],
    views: ['city', 'central', 'south'],
    note: 'Coverage follows the supplied case inventory. By-right records may require a separate search.'
  },
  {
    topic: 'Service beyond rail',
    date: 'Metro bus schedule · November 6–7, 2026',
    title: 'Transit Service Beyond Rail',
    lede: 'The same 235 high-burden tracts below the rail threshold are screened for frequent scheduled Metro bus service across six windows.',
    metrics: [['97 / 104 / 16', 'Friday morning / midday / evening'], ['52 / 68 / 7', 'Saturday morning / midday / evening']],
    mapTitle: 'Transit Service Beyond Rail',
    mapSubtitle: 'Tracts with at least half their area covered by qualifying bus-stop buffers. Friday morning, midday and evening: 97, 104 and 16 of 235. Saturday: 52, 68 and 7.',
    layers: [],
    views: ['city', 'valley', 'south'],
    note: 'The six windows use Friday November 6 and Saturday November 7, 2026, Pacific Time. Coverage uses straight-line 400 m buffers around Metro bus stops with scheduled gaps of at most 15 minutes throughout the window. At Van Nuys / Sherman Way, stop 430, the longest scheduled gaps on route 233 northbound are 10, 10 and 27 minutes on Friday and 13, 12 and 29 on Saturday.'
  },
  {
    topic: 'Two neighborhoods',
    date: 'October 2017 Tier reference · 2017–2023 filings',
    title: 'A boundary changes what shows up in the count.',
    lede: 'These adjoining tracts have similar rent burden and both meet the historical rail threshold. One records mapped TOC activity. Its neighbor has zero mapped filings.',
    metrics: [['79.0% / 76.4%', 'rent burden / rail coverage · tract 2361.01'], ['78.1% / 76.7%', 'rent burden / rail coverage · tract 2362.03']],
    mapTitle: 'TOC Eligibility and Recorded Filings',
    mapSubtitle: 'Tract 2361.01: 79.0% rent burden, 76.4% rail coverage and one mapped filing. Tract 2362.03: 78.1% rent burden, 76.7% rail coverage and zero mapped filings. Two separate boundary details measure distances of 14.8 m and 13.9 m to nearby filing points.',
    layers: [['activity', 'Filing activity'], ['tiers', '2017 TOC tiers']],
    views: ['pair', 'west', 'east'],
    note: 'The mapped filing point at 4006 W Martin Luther King Jr Blvd intersects APN 5032-007-019. The October 2017 reference shows Tier 3 at the point. Its filing-date Tier and construction status are unknown. The case proposes 70 homes, including seven extremely low-income units, and was approved with conditions on April 13, 2022.'
  }
];

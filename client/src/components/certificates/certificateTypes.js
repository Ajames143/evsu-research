/**
 * The five kinds of research certificate, mirroring CERTIFICATE_TYPES in
 * server/domain/certificate.js. The wording here is what the request picker and
 * the built-in certificate layout show for each.
 */
export const CERTIFICATE_TYPES = [
  {
    key: 'published',
    label: 'Published',
    icon: 'fa-book-open',
    description: 'A paper published in a journal, book or book chapter.',
    recordNoun: 'published paper',
    heading: 'Certificate of Research Publication',
    phrase: 'for having successfully published the scholarly research work entitled:',
  },
  {
    key: 'completed',
    label: 'Completed',
    icon: 'fa-flag-checkered',
    description: 'A research project that has been completed.',
    recordNoun: 'completed research project',
    heading: 'Certificate of Completed Research',
    phrase: 'for having successfully completed the research entitled:',
  },
  {
    key: 'ongoing',
    label: 'On-Going',
    icon: 'fa-hourglass-half',
    description: 'A research project that is currently on-going.',
    recordNoun: 'on-going research project',
    heading: 'Certificate of On-Going Research',
    phrase: 'for conducting the on-going research entitled:',
  },
  {
    key: 'ip_products',
    label: 'IP Products',
    icon: 'fa-lightbulb',
    description: 'A patent, utility model, copyright or other IP that has been filed or granted.',
    recordNoun: 'IP product',
    heading: 'Certificate of Intellectual Property',
    phrase: 'for the intellectual property product entitled:',
  },
  {
    key: 'cw',
    label: 'Creative Work',
    icon: 'fa-palette',
    description: 'A creative work that has been exhibited, performed or published.',
    recordNoun: 'creative work',
    heading: 'Certificate of Creative Work',
    phrase: 'for the creative work entitled:',
  },
];

export const CERTIFICATE_TYPE_MAP = Object.fromEntries(CERTIFICATE_TYPES.map((t) => [t.key, t]));

/** The type a certificate row belongs to; rows from before types existed are Published. */
export function certificateTypeOf(key) {
  return CERTIFICATE_TYPE_MAP[key] || CERTIFICATE_TYPE_MAP.published;
}

/** IP statuses (tech_transfers.ip_status) at which a filing exists to be certified. */
export const IP_CERTIFIABLE_STATUSES = ['filed', 'granted'];

export const IP_STAGE_LABELS = {
  potential: 'Potential IP Identified',
  referred: 'Referred to Innovation Office',
  assessment: 'IP Assessment',
  application_prepared: 'Application Prepared',
  filed: 'Filed',
  granted: 'Registered/Granted',
};

export const IP_TYPE_LABELS = {
  patent: 'Patent',
  utility_model: 'Utility Model',
  industrial_design: 'Industrial Design',
  copyright: 'Copyright',
  trademark: 'Trademark',
  trade_secret: 'Trade Secret',
};

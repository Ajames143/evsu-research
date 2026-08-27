// UN Sustainable Development Goal agendas as the URDEA section asks for them:
// each agenda offers a list of targets, and each target its own list of
// indicators. The proposal form renders this table instead of spelling out
// ~175 near-identical radio-group blocks, and the submit handler walks it to
// build the sdg_*_target / sdg_*_indicator fields.
//
// Per entry:
//   agenda       the URDEA radio value that reveals the agenda's targets
//   field        submit-field prefix — `${field}_target`, `${field}_indicator`
//   title/prompt heading and helper line of the target card
//   multi        show the "(Choose 1 that fit best your Paper)" hint
//   targets[]    same title/prompt/multi shape for each indicator card
//
// `multi` is stored rather than derived from the indicator count: a handful of
// cards in the original form carried the hint over a single option (and SDG
// 17.3 omits it over two), and this table keeps the form rendering as it did.
export const SDG_AGENDAS = [
  {
    agenda: 'No Poverty',
    field: 'sdg_no_poverty',
    title: 'SDG 1 No Poverty Description',
    prompt: 'No Poverty Description',
    multi: true,
    targets: [
      {
        value: '1.1 By 2030, eradicate extreme poverty for all people everywhere, currently measured as people living on less than $1.25 a day',
        title: 'SDG 1 No Poverty Indicator 1.1',
        prompt: 'No Poverty Indicator 1.1',
        multi: false,
        indicators: [
          '1.1.1 Proportion of the population living below the international poverty line by sex, age, employment status and geographic location (urban/rural)',
        ],
      },
      {
        value: '1.2 By 2030, reduce at least by half the proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions.',
        title: 'SDG 1 No Poverty Indicator 1.2',
        prompt: 'No Poverty Indicator 1.2',
        multi: true,
        indicators: [
          '1.2.1 Proportion of population living below the national poverty line, by sex and age',
          '1.2.2 Proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions',
        ],
      },
      {
        value: '1.3 Implement nationally appropriate social protection systems and measures for all, including floors, and by 2030 achieve substantial coverage of the poor and the vulnerable.',
        title: 'SDG 1 No Poverty Indicator 1.3',
        prompt: 'No Poverty Indicator 1.3',
        multi: false,
        indicators: [
          '1.3.1 Proportion of population covered by social protection floors/systems, by sex, distinguishing children, unemployed persons, older persons, persons with disabilities, pregnant women, newborns, work injury victims, and the poor and the vulnerable',
        ],
      },
      {
        value: '1.4 By 2030, ensure that all men and women, in particular the poor and the vulnerable, have equal rights to economic resources, as well as access to basic services, ownership and control over land and other forms of property, inheritance, natural resources, appropriate new technology and financial services, including microfinance.',
        title: 'SDG 1 No Poverty Indicator 1.4',
        prompt: 'No Poverty Indicator 1.4',
        multi: true,
        indicators: [
          '1.4.1 Proportion of population living in households with access to basic services',
          '1.4.2 Proportion of total adult population with secure tenure rights to land, (a) with legally recognized documentation, and (b) who perceive their rights to land as secure, by sex and type of tenure',
        ],
      },
      {
        value: '1.5 By 2030, build the resilience of the poor and those in vulnerable situations and reduce their exposure and vulnerability to climate-related extreme events and other economic, social and environmental shocks and disasters',
        title: 'SDG 1 No Poverty Indicator 1.5',
        prompt: 'No Poverty Indicator 1.5',
        multi: true,
        indicators: [
          '1.5.1 Number of deaths, missing persons and directly affected persons attributed to disasters per 100,000 population',
          '1.5.2 Direct disaster economic loss in relation to global gross domestic product (GDP)',
          '1.5.3 Number of countries that adopt and implement national disaster risk reduction strategies in line with the Sendai Framework for Disaster Risk Reduction 2015-2030',
          '1.5.4 Proportion of local governments that adopt and implement local disaster risk reduction strategies in line with national disaster risk reduction strategies',
        ],
      },
      {
        value: '1.a Ensure significant mobilization of resources from a variety of sources, including through enhanced development cooperation, in order to provide adequate and predictable means for developing countries, in particular least developed countries, to implement programmes and policies to end poverty in all its dimensions.',
        title: 'No Poverty Indicator 1.a',
        prompt: 'No Poverty Indicator 1.a',
        multi: true,
        indicators: [
          "1.a.1 Total official development assistance grants from all donors that focus on poverty reduction as a share of the recipient country's gross national income",
          '1.a.2 Proportion of total government spending on essential services (education, health and social protection)',
        ],
      },
      {
        value: '1.b Create sound policy frameworks at the national, regional and international levels, based on pro-poor and gender sensitive development strategies, to support accelerated investment in poverty eradication actions.',
        title: 'No Poverty Indicator 1.b',
        prompt: 'No Poverty Indicator 1.b',
        multi: true,
        indicators: [
          '1.b.1 Proportion of government recurrent and capital spending to sectors that disproportionately benefit women, the poor and vulnerable groups',
        ],
      },
    ],
  },
  {
    agenda: 'Zero Hunger',
    field: 'sdg_zero_hunger',
    title: 'SDG 2 Zero Hunger Description',
    prompt: 'Zero Hunger Description',
    multi: true,
    targets: [
      {
        value: '2.1 By 2030, end hunger and ensure access by all people, in particular the poor and people in vulnerable situations, including infants, to safe, nutritious and sufficient food all year round.',
        title: 'SDG 2 Zero Hunger Indicator 2.1',
        prompt: 'Zero Hunger Indicator 2.1',
        multi: true,
        indicators: [
          '2.1.1 Prevalence of undernourishment',
          '2.1.2 Prevalence of moderate or severe food insecurity in the population, based on the Food Insecurity Experience Scale (FIES)',
        ],
      },
      {
        value: '2.2 By 2030, end all forms of malnutrition, including achieving, by 2025, the internationally agreed targets on stunting and wasting in children under 5 years of age, and address the nutritional needs of adolescent girls, pregnant and lactating women and older persons.',
        title: 'Zero Hunger Indicator 2.2',
        prompt: 'Zero Hunger Indicator 2.2',
        multi: true,
        indicators: [
          '2.2.1 Prevalence of stunting (height for age <-2 standard deviation from the median of the World Health Organization (WHO) Child Growth Standards) among children under 5 years of age',
          '2.2.2 Prevalence of malnutrition (weight for height >+2 or <-2 standard deviation from the median of the WHO Child Growth Standards) among children under 5 years of age, by type (wasting and overweight)',
          '2.2.3 Prevalence of anemia in women aged 15 to 49 years, by pregnancy status (percentage)',
        ],
      },
      {
        value: '2.3 By 2030, double the agricultural productivity and incomes of small-scale food producers, in particular women, indigenous peoples, family farmers, pastoralists and fishers, including through secure and equal access to land, other productive resources and inputs, knowledge, financial services, markets and opportunities for value addition and non-farm employment.',
        title: 'Zero Hunger Indicator 2.3',
        prompt: 'Zero Hunger Indicator 2.3',
        multi: true,
        indicators: [
          '2.3.1 Volume of production per labour unit by classes of farming/pastoral/ forestry enterprise size',
          '2.3.2 Average income of small-scale food producers, by sex and indigenous status',
        ],
      },
      {
        value: '2.4 By 2030, ensure sustainable food production systems and implement resilient agricultural practices that increase productivity and production, that help maintain ecosystems, that strengthen capacity for adaptation to climate change, extreme weather, drought, flooding and other disasters and that progressively improve land and soil quality.',
        title: 'Zero Hunger Indicator 2.4',
        prompt: 'Zero Hunger Indicator 2.4',
        multi: false,
        indicators: [
          '2.4.1 Proportion of agricultural area under productive and sustainable agricultural practices',
        ],
      },
      {
        value: '2.5 By 2020, maintain the genetic diversity of seeds, cultivated plants and farmed and domesticated animals and their related wild species, including through soundly managed and diversified seed and plant banks at the national, regional and international levels, and promote access to and fair and equitable sharing of benefits arising from the utilization of genetic resources and associated traditional knowledge, as internationally agreed.',
        title: 'Zero Hunger Indicator 2.5',
        prompt: 'Zero Hunger Indicator 2.5',
        multi: true,
        indicators: [
          '2.5.1 Number of plant and animal genetic resources for food and agriculture secured in either medium or long-term conservation facilities',
          '2.5.2 Proportion of local breeds classified as being at risk of extinction',
        ],
      },
      {
        value: '2.a Increase investment, including through enhanced international cooperation, in rural infrastructure, agricultural research and extension services, technology development and plant and livestock gene banks in order to enhance agricultural productive capacity in developing countries, in particular least developed countries.',
        title: 'Zero Hunger Indicator 2.a',
        prompt: 'Zero Hunger Indicator 2.a',
        multi: false,
        indicators: [
          '2.a.1 The agriculture orientation index for government expenditures',
        ],
      },
      {
        value: '2.b Correct and prevent trade restrictions and distortions in world agricultural markets, including through the parallel elimination of all forms of agricultural export subsidies and all export measures with equivalent effect, in accordance with the mandate of the Doha Development Round.',
        title: 'Zero Hunger Indicator 2.b',
        prompt: 'Zero Hunger Indicator 2.b',
        multi: false,
        indicators: [
          '2.b.1 Agricultural export subsidies',
        ],
      },
      {
        value: '2.c Adopt measures to ensure the proper functioning of food commodity markets and their derivatives and facilitate timely access to market information, including on food reserves, in order to help limit extreme food price volatility.',
        title: 'Zero Hunger Indicator 2.c',
        prompt: 'Zero Hunger Indicator 2.c',
        multi: false,
        indicators: [
          '2.c.1 Indicator of food price anomalies',
        ],
      },
    ],
  },
  {
    agenda: 'Good Health and Well-being',
    field: 'sdg_good_health',
    title: 'SDG 3 Good Health and Well-Being Description',
    prompt: 'Good Health and Well-being Description',
    multi: true,
    targets: [
      {
        value: '3.1 By 2030, reduce the global maternal mortality ratio to less than 70 per 100,000 live births.',
        title: 'SDG 3 Good Health and Well-Being Indicator 3.1',
        prompt: 'Good Health and Well-Being Description 3.1',
        multi: true,
        indicators: [
          '3.1.1 Maternal mortality ratio',
          '3.1.2 Proportion of births attended by skilled health personnel',
        ],
      },
      {
        value: '3.2 By 2030, end preventable deaths of newborns and children under 5 years of age, with all countries aiming to reduce neonatal mortality to at least as low as 12 per 1,000 live births and under-5 mortality to at least as low as 25 per 1,000 live births.',
        title: 'Good Health and Well-Being Description 3.2',
        prompt: 'Good Health and Well-Being Description 3.2',
        multi: true,
        indicators: [
          '3.2.1 Under-five mortality rate',
          '3.2.2 Neonatal mortality rate',
        ],
      },
      {
        value: '3.3 By 2030, end the epidemics of AIDS, tuberculosis, malaria and neglected tropical diseases and combat hepatitis, water-borne diseases and other communicable diseases.',
        title: 'Good Health and Well-Being Description 3.3',
        prompt: 'Good Health and Well-Being Description 3.3',
        multi: true,
        indicators: [
          '3.3.1 Number of new HIV infections per 1,000 uninfected population by sex, age and key populations',
          '3.3.2 Tuberculosis incidence per 100,000 population',
          '3.3.3 Malaria incidence per 1,000 population',
          '3.3.4 Hepatitis B incidence per 100,000 population',
          '3.3.5 Number of people requiring interventions against neglected tropical diseases',
        ],
      },
      {
        value: '3.4 By 2030, reduce by one third premature mortality from non-communicable diseases through prevention and treatment and promote mental health and well-being.',
        title: 'Good Health and Well-Being Description 3.4',
        prompt: 'Good Health and Well-Being Description 3.4',
        multi: false,
        indicators: [
          '3.4.1 Mortality rate attributed to cardiovascular disease, cancer, diabetes or chronic respiratory disease',
        ],
      },
      {
        value: '3.5 Strengthen the prevention and treatment of substance abuse, including narcotic drug abuse and harmful use of alcohol.',
        title: 'Good Health and Well-Being Description 3.5',
        prompt: 'Good Health and Well-Being Description 3.5',
        multi: true,
        indicators: [
          '3.5.1 Coverage of treatment interventions (pharmacological, psychosocial and rehabilitation and aftercare services) for substance use disorders',
          '3.5.2 Alcohol per capita consumption (aged 15 years and older) within a calendar year in litres of pure alcohol',
        ],
      },
      {
        value: '3.6 By 2020, halve the number of global deaths and injuries from road traffic accidents.',
        title: 'Good Health and Well-Being Description 3.6',
        prompt: 'Good Health and Well-Being Description 3.6',
        multi: false,
        indicators: [
          '3.6.1 Death rate due to road traffic injuries',
        ],
      },
      {
        value: '3.7 By 2030, ensure universal access to sexual and reproductive health-care services, including for family planning, information and education, and the integration of reproductive health into national strategies and programmes.',
        title: 'Good Health and Well-Being Description 3.7',
        prompt: 'Good Health and Well-Being Description 3.7',
        multi: true,
        indicators: [
          '3.7.1 Proportion of women of reproductive age (aged 15-49) who have their need for family planning satisfied with modern methods',
          '3.7.2 Adolescent birth rate (aged 10-14 year; aged 15- 19 years) per 1,000 women in that age group',
        ],
      },
      {
        value: '3.8 Achieve universal health coverage, including financial risk protection, access to quality essential health-care services and access to safe, effective, quality and affordable essential medicines and vaccines for all.',
        title: 'Good Health and Well-Being Description 3.8',
        prompt: 'Good Health and Well-Being Description 3.8',
        multi: true,
        indicators: [
          '3.8.1 Coverage of essential health services',
          '3.8.2 Proportion of population with large household expenditures on health as a share of total household expenditure or income',
        ],
      },
      {
        value: '3.9 By 2030, substantially reduce the number of deaths and illnesses from hazardous chemicals and air, water and soil pollution and contamination',
        title: 'Good Health and Well-Being Description 3.9',
        prompt: 'Good Health and Well-Being Description 3.9',
        multi: true,
        indicators: [
          '3.9.1 Mortality rate attributed to household and ambient air pollution',
          '3.9.2 Mortality rate attributed to unsafe water, unsafe sanitation and lack of hygiene (exposure to unsafe Water, Sanitation and Hygiene for All (WASH) services)',
          '3.9.3 Mortality rate attributed to unintentional poisoning',
        ],
      },
      {
        value: '3.a Strengthen the implementation of the World Health Organization Framework Convention on Tobacco Control in all countries, as appropriate.',
        title: 'Good Health and Well-Being Description 3.a',
        prompt: 'Good Health and Well-Being Description 3.a',
        multi: false,
        indicators: [
          '3.a.1 Age-standardized prevalence of current tobacco use among persons aged 15 years and older',
        ],
      },
      {
        value: '3.b Support the research and development of vaccines and medicines for the communicable and non-communicable diseases that primarily affect developing countries, provide access to affordable essential medicines and vaccines, in accordance with the Doha Declaration on the TRIPS Agreement and Public Health, which affirms the right of developing countries to use to the full the provisions in the Agreement on Trade-Related Aspects of Intellectual Property Rights regarding flexibilities to protect public health, and, in particular, provide access to medicines for all.',
        title: 'Good Health and Well-Being Description 3.b',
        prompt: 'Good Health and Well-Being Description 3.b',
        multi: true,
        indicators: [
          '3.b.1 Proportion of the target population covered by all vaccines included in their national programme',
          '3.b.2 Total net official development assistance to medical research and basic health sectors',
          '3.b.3 Proportion of health facilities that have a core set of relevant essential medicines available and affordable on a sustainable basis',
        ],
      },
      {
        value: '3.c Substantially increase health financing and the recruitment, development, training and retention of the health workforce in developing countries, especially in least developed countries and small island developing States.',
        title: 'Good Health and Well-Being Description 3.c',
        prompt: 'Good Health and Well-Being Description 3.c',
        multi: false,
        indicators: [
          '3.c.1 Health worker density and distribution',
        ],
      },
      {
        value: '3.d Substantially increase health financing and the recruitment, development, training and retention of the health workforce in developing countries, especially in least developed countries and small island developing States.​',
        title: 'Good Health and Well-Being Description 3.d',
        prompt: 'Good Health and Well-Being Description 3.d',
        multi: true,
        indicators: [
          '3.d.1 International Health Regulations (IHR) capacity and health emergency preparedness',
          '3.d.2 Percentage of bloodstream infections due to selected antimicrobial-resistant organisms',
        ],
      },
    ],
  },
  {
    agenda: 'Quality Education',
    field: 'sdg_quality_education',
    title: 'SDG 4 Quality Education Description',
    prompt: 'Quality Education Description',
    multi: true,
    targets: [
      {
        value: '4.1 By 2030, ensure that all girls and boys complete free, equitable and quality primary and secondary education leading to relevant and effective learning outcomes.',
        title: 'SDG 4 Quality Education Indicator 4.1',
        prompt: 'Quality Education Indicator 4.1',
        multi: true,
        indicators: [
          '4.1.1 Proportion of children and young people: (a) in grades 2/3; (b) at the end of primary; and (c) at the end of lower secondary achieving at least a minimum proficiency level in (i) reading and (ii) mathematics, by sex',
          '4.1.2 Completion rate (primary education, lower secondary education, upper secondary education)',
        ],
      },
      {
        value: '4.2 By 2030, ensure that all girls and boys have access to quality early childhood development, care and pre-primary education so that they are ready for primary education.',
        title: 'Quality Education Indicator 4.2',
        prompt: 'Quality Education Indicator 4.2',
        multi: true,
        indicators: [
          '4.2.1 Proportion of children aged 24-59 months who are developmentally on track in health, learning and psychosocial well-being, by sex',
          '4.2.2 Participation rate in organized learning (one year before the official primary entry age), by sex',
        ],
      },
      {
        value: '4.3 By 2030, ensure equal access for all women and men to affordable and quality technical, vocational and tertiary education, including university.',
        title: 'Quality Education Indicator 4.3',
        prompt: 'Quality Education Indicator 4.3',
        multi: false,
        indicators: [
          '4.3.1 Participation rate of youth and adults in formal and non-formal education and training in the previous 12 months, by sex',
        ],
      },
      {
        value: '4.4 By 2030, substantially increase the number of youth and adults who have relevant skills, including technical and vocational skills, for employment, decent jobs and entrepreneurship.',
        title: 'Quality Education Indicator 4.4',
        prompt: 'Quality Education Indicator 4.4',
        multi: true,
        indicators: [
          '4.4.1 Proportion of youth and adults with information and communications technology (ICT) skills, by type of skill',
        ],
      },
      {
        value: '4.5 By 2030, eliminate gender disparities in education and ensure equal access to all levels of education and vocational training for the vulnerable, including persons with disabilities, indigenous peoples and children in vulnerable situations.',
        title: 'Quality Education Indicator 4.5',
        prompt: 'Quality Education Indicator 4.5',
        multi: false,
        indicators: [
          '4.5.1 Parity indices (female/male, rural/urban, bottom/top wealth quintile and others such as disability status, indigenous peoples and conflict affected, as data become available) for all education indicators on this list that can be disaggregated',
        ],
      },
      {
        value: '4.6 By 2030, ensure that all youth and a substantial proportion of adults, both men and women, achieve literacy and numeracy.',
        title: 'Quality Education Indicator 4.6',
        prompt: 'Quality Education Indicator 4.6',
        multi: false,
        indicators: [
          '4.6.1 Proportion of population in a given age group achieving at least a fixed level of proficiency in functional (a) literacy and (b) numeracy skills, by sex',
        ],
      },
      {
        value: "4.7 By 2030, ensure that all learners acquire the knowledge and skills needed to promote sustainable development, including, among others, through education for sustainable development and sustainable lifestyles, human rights, gender equality, promotion of a culture of peace and non-violence, global citizenship and appreciation of cultural diversity and of culture's contribution to sustainable development.",
        title: 'Quality Education Indicator 4.7',
        prompt: 'Quality Education Indicator 4.7',
        multi: false,
        indicators: [
          '4.7.1 Extent to which (i) global citizenship education and (ii) education for sustainable development, including gender equality and human rights, are mainstreamed at all levels in: (a) national education policies, (b) curricula, (c) teacher education and (d) student assessment',
        ],
      },
      {
        value: '4.a Build and upgrade education facilities that are child, disability and gender sensitive and provide safe, non-violent, inclusive and effective learning environments for all.',
        title: 'Quality Education Indicator 4.a',
        prompt: 'Quality Education Indicator 4.a',
        multi: false,
        indicators: [
          '4.a.1 Proportion of schools offering basic services, by type of service',
        ],
      },
      {
        value: '4.b By 2020, substantially expand globally the number of scholarships available to developing countries, in particular least developed countries, small island developing States and African countries, for enrolment in higher education, including vocational training and information and communications technology, technical, engineering and scientific programmes, in developed countries and other developing countries.',
        title: 'Quality Education Indicator 4.b',
        prompt: 'Quality Education Indicator 4.b',
        multi: false,
        indicators: [
          '4.b.1 Volume of official development assistance flows for scholarships by sector and type of study',
        ],
      },
      {
        value: '4.c By 2030, substantially increase the supply of qualified teachers, including through international cooperation for teacher training in developing countries, especially least developed countries and small island developing States.',
        title: 'Quality Education Indicator 4.c',
        prompt: 'Quality Education Indicator 4.c',
        multi: false,
        indicators: [
          '4.c.1 Proportion of teachers with the minimum required qualifications, by education level',
        ],
      },
    ],
  },
  {
    agenda: 'Gender Equality',
    field: 'sdg_gender_equality',
    title: 'SDG 5 Gender Equality Description',
    prompt: 'Gender Equality Description',
    multi: true,
    targets: [
      {
        value: '5.1 End all forms of discrimination against all women and girls everywhere.',
        title: 'SDG 5 Gender Equality Indicator 5.1',
        prompt: 'Gender Equality Indicator 5.1',
        multi: false,
        indicators: [
          '5.1.1 Whether or not legal frameworks are in place to promote, enforce and monitor equality and non-discrimination on the basis of sex',
        ],
      },
      {
        value: '5.2 Eliminate all forms of violence against all women and girls in the public and private spheres, including trafficking and sexual and other types of exploitation.',
        title: 'Gender Equality Indicator 5.2',
        prompt: 'Gender Equality Indicator 5.2',
        multi: true,
        indicators: [
          '5.2.1 Proportion of ever-partnered women and girls aged 15 years and older subjected to physical, sexual or psychological violence by a current or former intimate partner in the previous 12 months, by form of violence and by age',
          '5.2.2 Proportion of women and girls aged 15 years and older subjected to sexual violence by persons other than an intimate partner in the previous 12 months, by age and place of occurrence',
        ],
      },
      {
        value: '5.3 Eliminate all harmful practices, such as child, early and forced marriage and female genital mutilation.',
        title: 'Gender Equality Indicator 5.3',
        prompt: 'Gender Equality Indicator 5.3',
        multi: true,
        indicators: [
          '5.3.1 Proportion of women aged 20-24 years who were married or in a union before age 15 and before age 18',
          '5.3.2 Proportion of girls and women aged 15-49 years who have undergone female genital mutilation/cutting, by age',
        ],
      },
      {
        value: '5.4 Recognize and value unpaid care and domestic work through the provision of public services, infrastructure and social protection policies and the promotion of shared responsibility within the household and the family as nationally appropriate.',
        title: 'Gender Equality Indicator 5.4',
        prompt: 'Gender Equality Indicator 5.4',
        multi: false,
        indicators: [
          '5.4.1 Proportion of time spent on unpaid domestic and care work, by sex, age and location',
        ],
      },
      {
        value: "5.5 Ensure women's full and effective participation and equal opportunities for leadership at all levels of decision-making in political, economic and public life.",
        title: 'Gender Equality Indicator 5.5',
        prompt: 'Gender Equality Indicator 5.5',
        multi: true,
        indicators: [
          '5.5.1 Proportion of seats held by women in (a)',
          '5.5.2 Proportion of women in managerial positions',
        ],
      },
      {
        value: '5.6 Ensure universal access to sexual and reproductive health and reproductive rights as agreed in accordance with the Programme of Action of the International Conference on Population and Development and the Beijing Platform for Action and the outcome documents of their review conferences.',
        title: 'Gender Equality Indicator 5.6',
        prompt: 'Gender Equality Indicator 5.6',
        multi: true,
        indicators: [
          '5.6.1 Proportion of women aged 15-49 years who make their own informed decisions regarding sexual relations, contraceptive use and reproductive health care',
          '5.6.2 Number of countries with laws and regulations that guarantee full and equal access to women and men aged 15 years and older to sexual and reproductive health care, information and education',
        ],
      },
      {
        value: '5.a Undertake reforms to give women equal rights to economic resources, as well as access to ownership and control over land and other forms of property, financial services, inheritance and natural resources, in accordance with national laws.',
        title: 'Gender Equality Indicator 5.a',
        prompt: 'Gender Equality Indicator 5.a',
        multi: true,
        indicators: [
          '5.a.1 (a) Proportion of total agricultural population with ownership or secure rights over agricultural land, by sex; and b) share of women among owners or rights-bearers of agricultural land, by type of tenure',
          "5.a.2 Proportion of countries where the legal framework (including customary law) guarantees women's equal rights to land ownership and/or control",
        ],
      },
      {
        value: '5.b Enhance the use of enabling technology, in particular information and communications technology, to promote the empowerment of women.',
        title: 'Gender Equality Indicator 5.b',
        prompt: 'Gender Equality Indicator 5.b',
        multi: false,
        indicators: [
          '5.b.1 Proportion of individuals who own a mobile telephone, by sex',
        ],
      },
      {
        value: '5.c Adopt and strengthen sound policies and enforceable legislation for the promotion of gender equality and the empowerment of all women and girls at all levels.',
        title: 'Gender Equality Indicator 5.c',
        prompt: 'Gender Equality Indicator 5.c',
        multi: false,
        indicators: [
          "5.c.1 Proportion of countries with systems to track and make public allocations for gender equality and women's empowerment",
        ],
      },
    ],
  },
  {
    agenda: 'Clean Water and Sanitation',
    field: 'sdg_clean_water',
    title: 'SDG 6 Clean Water and Sanitation Description',
    prompt: 'Clean Water and Sanitation Description',
    multi: true,
    targets: [
      {
        value: '6.1 By 2030, achieve universal and equitable access to safe and affordable drinking water for all.',
        title: 'SDG 6 Clean Water and Sanitation Indicator 6.1',
        prompt: 'Clean Water and Sanitation Indicator 6.1',
        multi: true,
        indicators: [
          '6.1.1 Proportion of population using safely managed drinking water services',
        ],
      },
      {
        value: '6.2 By 2030, achieve access to adequate and equitable sanitation and hygiene for all and end open defecation, paying special attention to the needs of women and girls and those in vulnerable situations.',
        title: 'Clean Water and Sanitation Indicator 6.2',
        prompt: 'Clean Water and Sanitation Indicator 6.2',
        multi: false,
        indicators: [
          '6.2.1 Proportion of population using (a) safely managed sanitation services and (b) a hand-washing facility with soap and water',
        ],
      },
      {
        value: '6.3 By 2030, improve water quality by reducing pollution, eliminating dumping and minimizing release of hazardous chemicals and materials, halving the proportion of untreated wastewater and substantially increasing recycling and safe reuse globally.',
        title: 'Clean Water and Sanitation Indicator 6.3',
        prompt: 'Clean Water and Sanitation Indicator 6.3',
        multi: true,
        indicators: [
          '6.3.1 Proportion of wastewater safely treated',
          '6.3.2 Proportion of bodies of water with good ambient water quality',
        ],
      },
      {
        value: '6.4 By 2030, substantially increase water-use efficiency across all sectors and ensure sustainable withdrawals and supply of freshwater to address water scarcity and substantially reduce the number of people suffering from water scarcity.',
        title: 'Clean Water and Sanitation Indicator 6.4',
        prompt: 'Clean Water and Sanitation Indicator 6.4',
        multi: true,
        indicators: [
          '6.4.1 Change in water-use efficiency over time',
          '6.4.2 Level of water stress: freshwater withdrawal as a proportion of available freshwater resources',
        ],
      },
      {
        value: '6.5 By 2030, implement integrated water resources management at all levels, including through transboundary cooperation as appropriate.',
        title: 'Clean Water and Sanitation Indicator 6.5',
        prompt: 'Clean Water and Sanitation Indicator 6.5',
        multi: true,
        indicators: [
          '6.5.1 Degree of integrated water resources management',
          '6.5.2 Proportion of transboundary basin area with an operational arrangement for water cooperation',
        ],
      },
      {
        value: '6.6 By 2020, protect and restore water-related ecosystems, including mountains, forests, wetlands, rivers, aquifers and lakes.',
        title: 'Clean Water and Sanitation Indicator 6.6',
        prompt: 'Clean Water and Sanitation Indicator 6.6',
        multi: false,
        indicators: [
          '6.6.1 Change in the extent of water-related ecosystems over time',
        ],
      },
      {
        value: '6.a By 2030, expand international cooperation and capacity-building support to developing countries in water- and sanitation-related activities and programmes, including water harvesting, desalination, water efficiency, wastewater treatment, recycling and reuse technologies.',
        title: 'Clean Water and Sanitation Indicator 6.a',
        prompt: 'Clean Water and Sanitation Indicator 6.a',
        multi: false,
        indicators: [
          '6.a.1 Amount of water- and sanitation-related official development assistance that is part of a government-coordinated spending plan',
        ],
      },
      {
        value: '6.b Support and strengthen the participation of local communities in improving water and sanitation management.',
        title: 'Clean Water and Sanitation Indicator 6.b',
        prompt: 'Clean Water and Sanitation Indicator 6.b',
        multi: false,
        indicators: [
          '6.b.1 Proportion of local administrative units with established and operational policies and procedures for participation of local communities in water and sanitation management',
        ],
      },
    ],
  },
  {
    agenda: 'Affordable and Clean Energy',
    field: 'sdg_clean_energy',
    title: 'SDG 7 Affordable and Clean Energy Description',
    prompt: 'Affordable and Clean Energy Description',
    multi: true,
    targets: [
      {
        value: '7.1 By 2030, ensure universal access to affordable, reliable and modern energy services.',
        title: 'SDG 7 Affordable and Clean Energy Indicator 7.1',
        prompt: 'Affordable and Clean Energy Indicator 7.1',
        multi: true,
        indicators: [
          '7.1.1 Proportion of population with access to electricity',
          '7.1.2 Proportion of population with primary reliance on clean fuels and technology',
        ],
      },
      {
        value: '7.2 By 2030, increase substantially the share of renewable energy in the global energy mix.',
        title: 'Affordable and Clean Energy Indicator 7.2',
        prompt: 'Affordable and Clean Energy Indicator 7.2',
        multi: false,
        indicators: [
          '7.2.1 Renewable energy share in the total final energy consumption',
        ],
      },
      {
        value: '7.3 By 2030, double the global rate of improvement in energy efficiency.',
        title: 'Affordable and Clean Energy Indicator 7.3',
        prompt: 'Affordable and Clean Energy Indicator 7.3',
        multi: false,
        indicators: [
          '7.3.1 Energy intensity measured in terms of primary energy and GDP',
        ],
      },
      {
        value: '7.a By 2030, enhance international cooperation to facilitate access to clean energy research and technology, including renewable energy, energy efficiency and advanced and cleaner fossil-fuel technology, and promote investment in energy infrastructure and clean energy technology.',
        title: 'Affordable and Clean Energy Indicator 7.a',
        prompt: 'Affordable and Clean Energy Indicator 7.a',
        multi: false,
        indicators: [
          '7.a.1 International financial flows to developing countries in support of clean energy research and development and renewable energy production, including in hybrid systems',
        ],
      },
      {
        value: '7.b By 2030, expand infrastructure and upgrade technology for supplying modern and sustainable energy services for all in developing countries, in particular least developed countries, small island developing States and landlocked developing countries, in accordance with their respective programmes of support.',
        title: 'Affordable and Clean Energy Indicator 7.b',
        prompt: 'Affordable and Clean Energy Indicator 7.b',
        multi: false,
        indicators: [
          '7.b.1 Installed renewable energy-generating capacity in developing countries (in watts per capita)',
        ],
      },
    ],
  },
  {
    agenda: 'Decent Work and Economic Growth',
    field: 'sdg_decent_work',
    title: 'SDG 8 Decent work and Economic Growth Description',
    prompt: 'Decent work and Economic Growth Description',
    multi: true,
    targets: [
      {
        value: '8.1 Sustain per capita economic growth in accordance with national circumstances and, in particular, at least 7 per cent gross domestic product growth per annum in the least developed countries.',
        title: 'SDG 8 Decent work and Economic Growth Indicator 8.1',
        prompt: 'Decent work and Economic Growth Indicator 8.1',
        multi: false,
        indicators: [
          '8.1.1 Annual growth rate of real GDP per capita',
        ],
      },
      {
        value: '8.2 Achieve higher levels of economic productivity through diversification, technological upgrading and innovation, including through a focus on high-value added and labour-intensive sectors.',
        title: 'Decent work and Economic Growth Indicator 8.2',
        prompt: 'Decent work and Economic Growth Indicator 8.2',
        multi: false,
        indicators: [
          '8.2.1 Annual growth rate of real GDP per employed person',
        ],
      },
      {
        value: '8.3 Promote development-oriented policies that support productive activities, decent job creation, entrepreneurship, creativity and innovation, and encourage the formalization and growth of micro-, small- and medium-sized enterprises, including through access to financial services.',
        title: 'Decent work and Economic Growth Indicator 8.3',
        prompt: 'Decent work and Economic Growth Indicator 8.3',
        multi: false,
        indicators: [
          '8.3.1 Proportion of informal employment in total employment, by sector and sex',
        ],
      },
      {
        value: '8.4 Improve progressively, through 2030, global resource efficiency in consumption and production and endeavour to decouple economic growth from environmental degradation, in accordance with the 10-Year Framework of Programmes on Sustainable Consumption and Production, with developed countries taking the lead.',
        title: 'Decent work and Economic Growth Indicator 8.4',
        prompt: 'Decent work and Economic Growth Indicator 8.4',
        multi: true,
        indicators: [
          '8.4.1 Material footprint, material footprint per capita, and material footprint per GDP',
          '8.4.2 Domestic material consumption, domestic material consumption per capita, and domestic material consumption per GDP',
        ],
      },
      {
        value: '8.5 By 2030, achieve full and productive employment and decent work for all women and men, including for young people and persons with disabilities, and equal pay for work of equal value.',
        title: 'Decent work and Economic Growth Indicator 8.5',
        prompt: 'Decent work and Economic Growth Indicator 8.5',
        multi: true,
        indicators: [
          '8.5.1 Average hourly earnings of female and male employees, by occupation, age and persons with disabilities',
          '8.5.2 Unemployment rate, by sex, age and persons with disabilities',
        ],
      },
      {
        value: '8.6 By 2020, substantially reduce the proportion of youth not in employment, education or training.',
        title: 'Decent work and Economic Growth Indicator 8.6',
        prompt: 'Decent work and Economic Growth Indicator 8.6',
        multi: false,
        indicators: [
          '8.6.1 Proportion of youth (aged 15-24 years) not in education, employment or training',
        ],
      },
      {
        value: '8.7 Take immediate and effective measures to eradicate forced labour, end modern slavery and human trafficking and secure the prohibition and elimination of the worst forms of child labour, including recruitment and use of child soldiers, and by 2025 end child labour in all its forms.',
        title: 'Decent work and Economic Growth Indicator 8.7',
        prompt: 'Decent work and Economic Growth Indicator 8.7',
        multi: true,
        indicators: [
          '8.7.1 Proportion and number of children aged 5-17 years engaged in child labour, by sex and age',
        ],
      },
      {
        value: '8.8 Protect labor rights and promote safe and secure working environments for all workers, including migrant workers, in particular women migrants, and those in precarious employment.',
        title: 'Decent work and Economic Growth Indicator 8.8',
        prompt: 'Decent work and Economic Growth Indicator 8.8',
        multi: true,
        indicators: [
          '8.8.1 Fatal and non-fatal occupational injuries per 100,000 workers, by sex and migrant status',
          '8.8.2 Level of national compliance with labour rights (freedom of association and collective bargaining) based on International Labour Organization (ILO) textual sources and national legislation, by sex and migrant status',
        ],
      },
      {
        value: '8.9 By 2030, devise and implement policies to promote sustainable tourism that creates jobs and promotes local culture and products.',
        title: 'Decent work and Economic Growth Indicator 8.9',
        prompt: 'Decent work and Economic Growth Indicator 8.9',
        multi: false,
        indicators: [
          '8.9.1 Tourism direct GDP as a proportion of total GDP and in growth rate',
        ],
      },
      {
        value: '8.10 Strengthen the capacity of domestic financial institutions to encourage and expand access to banking, insurance and financial services for all.',
        title: 'Decent work and Economic Growth Indicator 8.10',
        prompt: 'Decent work and Economic Growth Indicator 8.10',
        multi: true,
        indicators: [
          '8.10.1 (a) Number of commercial bank branches per 100,000 adults and (b) number of automated teller machines (ATMs) per 100,000 adults',
          '8.10.2 Proportion of adults (15 years and older) with an account at a bank or other financial institution or with a mobile-money-service provider',
        ],
      },
      {
        value: '8.a Increase Aid for Trade support for developing countries, in particular least developed countries, including through the Enhanced Integrated Framework for Trade-related Technical Assistance to Least Developed Countries.',
        title: 'Decent work and Economic Growth Indicator 8.a',
        prompt: 'Decent work and Economic Growth Indicator 8.a',
        multi: false,
        indicators: [
          '8.a.1 Aid for Trade commitments and disbursements',
        ],
      },
      {
        value: '8.b By 2020, develop and operationalize a global strategy for youth employment and implement the Global Jobs Pact of the International Labour Organization.',
        title: 'Decent work and Economic Growth Indicator 8.b',
        prompt: 'Decent work and Economic Growth Indicator 8.b',
        multi: false,
        indicators: [
          '8.b.1 Existence of a developed and operationalized national strategy for youth employment, as a distinct strategy or as part of a national employment strategy',
        ],
      },
    ],
  },
  {
    agenda: 'Industry, Innovation and Infrastructure',
    field: 'sdg_industry',
    title: 'SDG 9  Industry, Innovation and Infrastructure Description',
    prompt: 'Industry, Innovation and Infrastructure Description',
    multi: true,
    targets: [
      {
        value: '9.1 Develop quality, reliable, sustainable and resilient infrastructure, including regional and transborder infrastructure, to support economic development and human well-being, with a focus on affordable and equitable access for all.',
        title: 'SDG 9  Industry, Innovation and Infrastructure Indicator 9.1',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.1',
        multi: true,
        indicators: [
          '9.1.1 Proportion of the rural population who live within 2 km of an all-season road',
          '9.1.2 Passenger and freight volumes, by mode of transport',
        ],
      },
      {
        value: "9.2 Promote inclusive and sustainable industrialization and, by 2030, significantly raise industry's share of employment and gross domestic product, in line with national circumstances, and double its share in least developed countries.",
        title: 'Industry, Innovation and Infrastructure Indicator 9.2',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.2',
        multi: true,
        indicators: [
          '9.2.1 Manufacturing value added as a proportion of GDP and per capita',
          '9.2.2 Manufacturing employment as a proportion of total employment',
        ],
      },
      {
        value: '9.3 Increase the access of small-scale industrial and other enterprises, in particular in developing countries, to financial services, including affordable credit, and their integration into value chains and markets.',
        title: 'Industry, Innovation and Infrastructure Indicator 9.3',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.3',
        multi: true,
        indicators: [
          '9.3.1 Proportion of small-scale industries in total industry value added',
          '9.3.2 Proportion of small-scale industries with a loan or line of credit',
        ],
      },
      {
        value: '9.4 By 2030, upgrade infrastructure and retrofit industries to make them sustainable, with increased resource-use efficiency and greater adoption of clean and environmentally sound technologies and industrial processes, with all countries taking action in accordance with their respective capabilities.',
        title: 'Industry, Innovation and Infrastructure Indicator 9.4',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.4',
        multi: false,
        indicators: [
          '9.4.1 CO2 emission per unit of value added',
        ],
      },
      {
        value: '9.5 Enhance scientific research, upgrade the technological capabilities of industrial sectors in all countries, in particular developing countries, including, by 2030, encouraging innovation and substantially increasing the number of research and development workers per 1 million people and public and private research and development spending.',
        title: 'Industry, Innovation and Infrastructure Indicator 9.5',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.5',
        multi: true,
        indicators: [
          '9.5.1 Research and development expenditure as a proportion of GDP',
          '9.5.2 Researchers (in full-time equivalent) per million inhabitants',
        ],
      },
      {
        value: '9.a Facilitate sustainable and resilient infrastructure development in developing countries through enhanced financial, technological and technical support to African countries, least developed countries, landlocked developing countries and small island developing States.',
        title: 'Industry, Innovation and Infrastructure Indicator 9.a',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.a',
        multi: false,
        indicators: [
          '9.a.1 Total official international support (official development assistance plus other official flows) to infrastructure',
        ],
      },
      {
        value: '9.b Support domestic technology development, research and innovation in developing countries, including by ensuring a conducive policy environment for, inter alia, industrial diversification and value addition to commodities.',
        title: 'Industry, Innovation and Infrastructure Indicator 9.b',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.b',
        multi: false,
        indicators: [
          '9.b.1 Proportion of medium and high-tech industry value added in total value added',
        ],
      },
      {
        value: '9.c Significantly increase access to information and communications technology and strive to provide universal and affordable access to the Internet in least developed countries by 2020.',
        title: 'Industry, Innovation and Infrastructure Indicator 9.c',
        prompt: 'Industry, Innovation and Infrastructure Indicator 9.c',
        multi: false,
        indicators: [
          '9.c.1 Proportion of population covered by a mobile network, by technology',
        ],
      },
    ],
  },
  {
    agenda: 'Reduced Inequality',
    field: 'sdg_reduced_inequality',
    title: 'SDG 10 Reduced Inequality Description',
    prompt: 'Reduced Inequality Description',
    multi: true,
    targets: [
      {
        value: '10.1 By 2030, progressively achieve and sustain income growth of the bottom 40 per cent of the population at a rate higher than the national average.',
        title: 'SDG 10 Reduced Inequality Indicator 10.1',
        prompt: 'Reduced Inequality Indicator 10.1',
        multi: false,
        indicators: [
          '10.1.1 Growth rates of household expenditure or income per capita among the bottom 40 per cent of the population and the total population',
        ],
      },
      {
        value: '10.2 By 2030, empower and promote the social, economic and political inclusion of all, irrespective of age, sex, disability, race, ethnicity, origin, religion or economic or other status.',
        title: 'Reduced Inequality Indicator 10.2',
        prompt: 'Reduced Inequality Indicator 10.2',
        multi: false,
        indicators: [
          '10.2.1 Proportion of people living below 50 per cent of median income, disaggregated by age, sex and persons with disabilities',
        ],
      },
      {
        value: '10.3 Ensure equal opportunity and reduce inequalities of outcome, including by eliminating discriminatory laws, policies and practices and promoting appropriate legislation, policies and action in this regard.',
        title: 'Reduced Inequality Indicator 10.3',
        prompt: 'Reduced Inequality Indicator 10.3',
        multi: false,
        indicators: [
          '10.3.1 Proportion of population reporting having personally felt discriminated against or harassed within the previous 12 months on the basis of a ground of discrimination prohibited under international human rights law',
        ],
      },
      {
        value: '10.4 Adopt policies, especially fiscal, wage and social protection policies, and progressively achieve greater equality.',
        title: 'Reduced Inequality Indicator 10.4',
        prompt: 'Reduced Inequality Indicator 10.4',
        multi: true,
        indicators: [
          '10.4.1 Labour share of GDP',
          '10.4.2 Redistributive impact of fiscal policy',
        ],
      },
      {
        value: '10.5 Adopt policies, especially fiscal, wage and social protection policies, and progressively achieve greater equality.​',
        title: 'Reduced Inequality Indicator 10.5',
        prompt: 'Reduced Inequality Indicator 10.5',
        multi: false,
        indicators: [
          '10.5.1 Financial Soundness Indicators',
        ],
      },
      {
        value: '10.6 Ensure enhanced representation and voice for developing countries in decision-making in global international economic and financial institutions in order to deliver more effective, credible, accountable and legitimate institutions.',
        title: 'Reduced Inequality Indicator 10.6',
        prompt: 'Reduced Inequality Indicator 10.6',
        multi: false,
        indicators: [
          '10.6.1 Proportion of members and voting rights of developing countries in international organizations',
        ],
      },
      {
        value: '10.7 Facilitate orderly, safe, regular and responsible migration and mobility of people, including through the implementation of planned and well-managed migration policies.',
        title: 'Reduced Inequality Indicator 10.7',
        prompt: 'Reduced Inequality Indicator 10.7',
        multi: true,
        indicators: [
          '10.7.1 Recruitment cost borne by employee as a proportion of monthly income earned in country of destination',
          '10.7.2 Number of countries with migration policies that facilitate orderly, safe, regular and responsible migration and mobility of people',
          '10.7.3 Number of people who died or disappeared in the process of migration towards an international destination',
          '10.7.4 Proportion of the population who are refugees, by country of origin',
        ],
      },
      {
        value: '10.a Implement the principle of special and differential treatment for developing countries, in particular least developed countries, in accordance with World Trade Organization agreements.',
        title: 'Reduced Inequality Indicator 10.a',
        prompt: 'Reduced Inequality Indicator 10.a',
        multi: false,
        indicators: [
          '10.a.1 Proportion of tariff lines applied to imports from least developed countries and developing countries with zero-tariff',
        ],
      },
      {
        value: '10.b Encourage official development assistance and financial flows, including foreign direct investment, to States where the need is greatest, in particular least developed countries, African countries, small island developing States and landlocked developing countries, in accordance with their national plans and programmes.',
        title: 'Reduced Inequality Indicator 10.b',
        prompt: 'Reduced Inequality Indicator 10.b',
        multi: false,
        indicators: [
          '10.b.1 Total resource flows for development, by recipient and donor countries and type of flow (e.g. official development assistance, foreign direct investment and other flows)',
        ],
      },
      {
        value: '10.c By 2030, reduce to less than 3 per cent the transaction costs of migrant remittances and eliminate remittance corridors with costs higher than 5 per cent.',
        title: 'Reduced Inequality Indicator 10.c',
        prompt: 'Reduced Inequality Indicator 10.c',
        multi: false,
        indicators: [
          '10.c.1 Remittance costs as a percentage of the amount remitted',
        ],
      },
    ],
  },
  {
    agenda: 'Sustainable Cities and Communities',
    field: 'sdg_sustainable_cities',
    title: 'SDG 11 Sustainable Cities and Communities Description',
    prompt: 'Sustainable Cities and Communities Description',
    multi: true,
    targets: [
      {
        value: '11.1 By 2030, ensure access for all to adequate, safe and affordable housing and basic services and upgrade slums.',
        title: 'SDG 11 Sustainable Cities and Communities Indicator 11.1',
        prompt: 'Sustainable Cities and Communities Indicator 11.1',
        multi: false,
        indicators: [
          '11.1.1 Proportion of urban population living in slums, informal settlements or inadequate housing',
        ],
      },
      {
        value: '11.2 By 2030, provide access to safe, affordable, accessible and sustainable transport systems for all, improving road safety, notably by expanding public transport, with special attention to the needs of those in vulnerable situations, women, children, persons with disabilities and older persons.',
        title: 'Sustainable Cities and Communities Indicator 11.2',
        prompt: 'Sustainable Cities and Communities Indicator 11.2',
        multi: false,
        indicators: [
          '11.2.1 Proportion of the population that has convenient access to public transport, by sex, age and persons with disabilities',
        ],
      },
      {
        value: '11.3 By 2030, enhance inclusive and sustainable urbanization and capacity for participatory, integrated and sustainable human settlement planning and management in all countries.',
        title: 'Sustainable Cities and Communities Indicator 11.3',
        prompt: 'Sustainable Cities and Communities Indicator 11.3',
        multi: true,
        indicators: [
          '11.3.1 Ratio of land consumption rate to population growth rate',
          '11.3.2 Proportion of cities with a direct participation structure of civil society in urban planning and management that operate regularly and democratically',
        ],
      },
      {
        value: "11.4 Strengthen efforts to protect and safeguard the world's cultural and natural heritage.",
        title: 'Sustainable Cities and Communities Indicator 11.4',
        prompt: 'Sustainable Cities and Communities Indicator 11.4',
        multi: false,
        indicators: [
          '11.4.1 Total per capita expenditure on the preservation, protection and conservation of all cultural and natural heritage, by source of funding (public, private), type of heritage (cultural, natural) and level of government (national, regional, and local/municipal)',
        ],
      },
      {
        value: '11.5 By 2030, significantly reduce the number of deaths and the number of people affected and substantially decrease the economic losses relative to gross domestic product caused by disasters, including water-related disasters, with a focus on protecting the poor and people in vulnerable situations.',
        title: 'Sustainable Cities and Communities Indicator 11.5',
        prompt: 'Sustainable Cities and Communities Indicator 11.5',
        multi: true,
        indicators: [
          '11.5.1 Number of deaths, missing persons and directly affected persons attributed to disasters per 100,000 population',
          '11.5.2 Direct economic loss in relation to global GDP, damage to critical infrastructure and number of disruptions to basic services, attributed to disasters',
        ],
      },
      {
        value: '11.6 By 2030, reduce the adverse per capita environmental impact of cities, including by paying special attention to air quality and municipal and other waste management.',
        title: 'Sustainable Cities and Communities Indicator 11.6',
        prompt: 'Sustainable Cities and Communities Indicator 11.6',
        multi: true,
        indicators: [
          '11.6.1 Proportion of municipal solid waste collected and managed in controlled facilities out of total municipal waste generated, by cities',
          '11.6.2 Annual mean levels of fine particulate matter (e.g. PM2.5 and PM10) in cities (population weighted)',
        ],
      },
      {
        value: '11.7 By 2030, provide universal access to safe, inclusive and accessible, green and public spaces, in particular for women and children, older persons and persons with disabilities.',
        title: 'Sustainable Cities and Communities Indicator 11.7',
        prompt: 'Sustainable Cities and Communities Indicator 11.7',
        multi: true,
        indicators: [
          '11.7.1 Average share of the built-up area of cities that is open space for public use for all, by sex, age and persons with disabilities',
          '11.7.2 Proportion of persons victim of physical or sexual harassment, by sex, age, disability status and place of occurrence, in the previous 12 months',
        ],
      },
      {
        value: '11.a Support positive economic, social and environmental links between urban, peri-urban and rural areas by strengthening national and regional development planning.',
        title: 'Sustainable Cities and Communities Indicator 11.a',
        prompt: 'Sustainable Cities and Communities Indicator 11.a',
        multi: false,
        indicators: [
          '11.a.1 Number of countries that have national urban policies or regional development plans that (a) respond to population dynamics; (b) ensure balanced territorial development; and (c) increase local fiscal space',
        ],
      },
      {
        value: '11.b By 2020, substantially increase the number of cities and human settlements adopting and implementing integrated policies and plans towards inclusion, resource efficiency, mitigation and adaptation to climate change, resilience to disasters, and develop and implement, in line with the Sendai Framework for Disaster Risk Reduction 2015-2030, holistic disaster risk management at all levels.',
        title: 'Sustainable Cities and Communities Indicator 11.b',
        prompt: 'Sustainable Cities and Communities Indicator 11.b',
        multi: true,
        indicators: [
          '11.b.1 Number of countries that adopt and implement national disaster risk reduction strategies in line with the Sendai Framework for Disaster Risk Reduction 2015-2030',
          '11.b.2 Proportion of local governments that adopt and implement local disaster risk reduction strategies in line with national disaster risk reduction strategies',
        ],
      },
      {
        value: '11.c Support least developed countries, including through financial and technical assistance, in building sustainable and resilient buildings utilizing local materials.',
        title: 'Sustainable Cities and Communities Indicator 11.c',
        prompt: 'Sustainable Cities and Communities Indicator 11.c',
        multi: false,
        indicators: [
          '11.c.1 Proportion of financial support to the least developed countries that is allocated to the construction and retrofitting of sustainable, resilient and resource-efficient buildings utilizing local materials',
        ],
      },
    ],
  },
  {
    agenda: 'Responsible Consumption and Production',
    field: 'sdg_responsible_consumption',
    title: 'SDG 12 Responsible Consumption and Production Description',
    prompt: 'Responsible Consumption and Production Description',
    multi: true,
    targets: [
      {
        value: '12.1 Implement the 10-year framework of programmes on sustainable consumption and production, all countries taking action, with developed countries taking the lead, taking into account the development and capabilities of developing countries.',
        title: 'SDG 12 Responsible Consumption and Production Indicator 12.1',
        prompt: 'Responsible Consumption and Production Indicator 12.1',
        multi: false,
        indicators: [
          '12.1.1 Number of countries developing, adopting or implementing policy instruments aimed at supporting the shift to sustainable consumption and production',
        ],
      },
      {
        value: '12.2 By 2030, achieve the sustainable management and efficient use of natural resources.',
        title: 'Responsible Consumption and Production Indicator 12.2',
        prompt: 'Responsible Consumption and Production Indicator 12.2',
        multi: true,
        indicators: [
          '12.2.1 Material footprint, material footprint per capita and material footprint per GDP',
          '12.2.2 Domestic material consumption, domestic material consumption per capita, and domestic material consumption per GDP',
        ],
      },
      {
        value: '12.3 By 2030, halve per capita global food waste at the retail and consumer levels and reduce food losses along production and supply chains, including post-harvest losses.',
        title: 'Responsible Consumption and Production Indicator 12.3',
        prompt: 'Responsible Consumption and Production Indicator 12.3',
        multi: false,
        indicators: [
          '12.3.1 (a) Food loss index and (b) food waste index',
        ],
      },
      {
        value: '12.4 By 2020, achieve the environmentally sound management of chemicals and all wastes throughout their life cycle, in accordance with agreed international frameworks, and significantly reduce their release to air, water and soil in order to minimize their adverse impacts on human health and the environment.',
        title: 'Responsible Consumption and Production Indicator 12.4',
        prompt: 'Responsible Consumption and Production Indicator 12.4',
        multi: true,
        indicators: [
          '12.4.1 Number of Parties to international multilateral environmental agreements on hazardous, and other chemicals that meet their commitments and obligations in transmitting information as required by each relevant agreement',
          '12.4.2 (a) Hazardous waste generated per capita; and (b) proportion of hazardous waste treated, by type of treatment',
        ],
      },
      {
        value: '12.5 By 2030, substantially reduce waste generation through prevention, reduction, recycling and reuse.',
        title: 'Responsible Consumption and Production Indicator 12.5',
        prompt: 'Responsible Consumption and Production Indicator 12.5',
        multi: false,
        indicators: [
          '12.5.1 National recycling rate, tons of material recycled',
        ],
      },
      {
        value: '12.6 Encourage companies, especially large and transnational companies, to adopt sustainable practices and to integrate sustainability information into their reporting cycle.',
        title: 'Responsible Consumption and Production Indicator 12.6',
        prompt: 'Responsible Consumption and Production Indicator 12.6',
        multi: false,
        indicators: [
          '12.6.1 Number of companies publishing sustainability reports',
        ],
      },
      {
        value: '12.7 Promote public procurement practices that are sustainable, in accordance with national policies and priorities.',
        title: 'Responsible Consumption and Production Indicator 12.7',
        prompt: 'Responsible Consumption and Production Indicator 12.7',
        multi: false,
        indicators: [
          '12.7.1 Degree of sustainable public procurement policies and action plan implementation',
        ],
      },
      {
        value: '12.8 By 2030, ensure that people everywhere have the relevant information and awareness for sustainable development and lifestyles in harmony with nature.',
        title: 'Responsible Consumption and Production Indicator 12.8',
        prompt: 'Responsible Consumption and Production Indicator 12.8',
        multi: false,
        indicators: [
          '12.8.1 Extent to which (i) global citizenship education and (ii) education for sustainable development (including climate change education) are mainstreamed in (a) national education policies; (b) curricula; (c) teacher education; and (d) student assessment',
        ],
      },
      {
        value: '12.a Support developing countries to strengthen their scientific and technological capacity to move towards more sustainable patterns of consumption and production.',
        title: 'Responsible Consumption and Production Indicator 12.a',
        prompt: 'Responsible Consumption and Production Indicator 12.a',
        multi: false,
        indicators: [
          '12.a.1 Installed renewable energy-generating capacity in developing countries (in watts per capita)',
        ],
      },
      {
        value: '12.b Develop and implement tools to monitor sustainable development impacts for sustainable tourism that creates jobs and promotes local culture and products.',
        title: 'Responsible Consumption and Production Indicator 12.b',
        prompt: 'Responsible Consumption and Production Indicator 12.b',
        multi: false,
        indicators: [
          '12.b.1 Implementation of standard accounting tools to monitor the economic and environmental aspects of tourism sustainability',
        ],
      },
      {
        value: '12.c Rationalize inefficient fossil-fuel subsidies that encourage wasteful consumption by removing market distortions, in accordance with national circumstances, including by restructuring taxation and phasing out those harmful subsidies, where they exist, to reflect their environmental impacts, taking fully into account their specific needs and conditions of developing countries and minimizing the possible adverse impacts on their development in a manner that protects the poor and the affected communities.',
        title: 'Responsible Consumption and Production Indicator 12.c',
        prompt: 'Responsible Consumption and Production Indicator 12.c',
        multi: false,
        indicators: [
          '12.c.1 Amount of fossil-fuel subsidies per unit of GDP (production and consumption)',
        ],
      },
    ],
  },
  {
    agenda: 'Climate Action',
    field: 'sdg_climate_action',
    title: 'SDG 13 Climate Action Description',
    prompt: 'Climate Action Description',
    multi: true,
    targets: [
      {
        value: '13.1 Strengthen resilience and adaptive capacity to climate-related hazards and natural disasters in all countries.',
        title: 'SDG 13 Climate Action Indicator 13.1',
        prompt: 'Climate Action Indicator 13.1',
        multi: true,
        indicators: [
          '13.1.1 Number of deaths, missing persons and directly affected persons attributed to disasters per 100,000 population',
          '13.1.2 Number of countries that adopt and implement national disaster risk reduction strategies in line with the Sendai Framework for Disaster Risk Reduction 2015-2030',
          '13.1.3 Proportion of local governments that adopt and implement local disaster risk reduction strategies in line with national disaster risk reduction strategies',
        ],
      },
      {
        value: '13.2 Integrate climate change measures into national policies, strategies and planning.',
        title: 'Climate Action Indicator 13.2',
        prompt: 'Climate Action Indicator 13.2',
        multi: true,
        indicators: [
          '13.2.1 Number of countries with nationally determined contributions, long-term strategies, national adaptation plans, strategies as reported in adaptation communications and national communications',
          '13.2.2 Total greenhouse gas emissions per year',
        ],
      },
      {
        value: '13.3 Improve education, awareness- raising and human and institutional capacity on climate change mitigation, adaptation, impact reduction and early warning.',
        title: 'Climate Action Indicator 13.3',
        prompt: 'Climate Action Indicator 13.3',
        multi: false,
        indicators: [
          '13.3.1 Extent to which (i) global citizenship education and (ii) education for sustainable development are mainstreamed in (a) national education policies; (b) curricula; (c) teacher education; and (d) student assessment',
        ],
      },
      {
        value: '13.a Implement the commitment undertaken by developed-country parties to the United Nations Framework Convention on Climate Change to a goal of mobilizing jointly $100 billion annually by 2020 from all sources to address the needs of developing countries in the context of meaningful mitigation actions and transparency on implementation and fully operationalize the Green Climate fund through its capitalization as soon as possible.',
        title: 'Climate Action Indicator 13.a',
        prompt: 'Climate Action Indicator 13.a',
        multi: false,
        indicators: [
          '13.a.1 Amounts provided and mobilized in United States dollars per year in relation to the continued existing collective mobilization goal of the $100 billion commitment through to 2025',
        ],
      },
      {
        value: '13.b Promote mechanisms for raising capacity for effective climate change-related planning and management in least developed countries, including focusing on women, youth and local and marginalized communities.',
        title: 'Climate Action Indicator 13.b',
        prompt: 'Climate Action Indicator 13.b',
        multi: false,
        indicators: [
          '13.b.1 Number of least developed countries and small island developing States with nationally determined contributions, long-term strategies, national adaptation plans, strategies as reported in adaptation communications and national communications',
        ],
      },
    ],
  },
  {
    agenda: 'Life Below Water',
    field: 'sdg_life_below_water',
    title: 'SDG 14 Life Below Water Description',
    prompt: 'Life Below Water Description',
    multi: true,
    targets: [
      {
        value: '14.1 By 2025, prevent and significantly reduce marine pollution of all kinds, in particular from land-based activities, including marine debris and nutrient pollution.',
        title: 'SDG 14 Life Below Water Indicator 14.1',
        prompt: 'Life Below Water Indicator 14.1',
        multi: false,
        indicators: [
          '14.1.1 (a) Index of coastal eutrophication; and (b) plastic debris density',
        ],
      },
      {
        value: '14.2 By 2020, sustainably manage and protect marine and coastal ecosystems to avoid significant adverse impacts, including by strengthening their resilience, and take action for their restoration in order to achieve healthy and productive oceans.',
        title: 'Life Below Water Indicator 14.2',
        prompt: 'Life Below Water Indicator 14.2',
        multi: false,
        indicators: [
          '14.2.1 Number of countries using ecosystem-based approaches to managing marine areas',
        ],
      },
      {
        value: '14.3 Minimize and address the impacts of ocean acidification, including through enhanced scientific cooperation at all levels.',
        title: 'Life Below Water Indicator 14.3',
        prompt: 'Life Below Water Indicator 14.3',
        multi: false,
        indicators: [
          '14.3.1 Average marine acidity (pH) measured at agreed suite of representative sampling stations',
        ],
      },
      {
        value: '14.4 By 2020, effectively regulate harvesting and end overfishing, illegal, unreported and unregulated fishing and destructive fishing practices and implement science-based management plans, in order to restore fish stocks in the shortest time feasible, at least to levels that can produce maximum sustainable yield as determined by their biological characteristics.',
        title: 'Life Below Water Indicator 14.4',
        prompt: 'Life Below Water Indicator 14.4',
        multi: false,
        indicators: [
          '14.4.1 Proportion of fish stocks within biologically sustainable levels',
        ],
      },
      {
        value: '14.5 By 2020, conserve at least 10 per cent of coastal and marine areas, consistent with national and international law and based on the best available scientific information.',
        title: 'Life Below Water Indicator 14.5',
        prompt: 'Life Below Water Indicator 14.5',
        multi: false,
        indicators: [
          '14.5.1 Coverage of protected areas in relation to marine areas',
        ],
      },
      {
        value: '14.6 By 2020, prohibit certain forms of fisheries subsidies which contribute to overcapacity and overfishing, eliminate subsidies that contribute to illegal, unreported and unregulated fishing and refrain from introducing new such subsidies, recognizing that appropriate and effective special and differential treatment for developing and least developed countries should be an integral part of the World Trade Organization fisheries subsidies negotiation.',
        title: 'Life Below Water Indicator 14.6',
        prompt: 'Life Below Water Indicator 14.6',
        multi: false,
        indicators: [
          '14.6.1 Degree of implementation of international instruments aiming to combat illegal, unreported and unregulated fishing',
        ],
      },
      {
        value: '14.7 By 2030, increase the economic benefits to small island developing States and least developed countries from the sustainable use of marine resources, including through sustainable management of fisheries, aquaculture and tourism.',
        title: 'Life Below Water Indicator 14.7',
        prompt: 'Life Below Water Indicator 14.7',
        multi: false,
        indicators: [
          '14.7.1 Sustainable fisheries as a percentage of GDP in small island developing States, least developed countries and all countries',
        ],
      },
      {
        value: '14.a Increase scientific knowledge, develop research capacity and transfer marine technology, taking into account the Intergovernmental Oceanographic Commission Criteria and Guidelines on the Transfer of Marine Technology, in order to improve ocean health and to enhance the contribution of marine biodiversity to the development of developing countries, in particular small island developing States and least developed countries.',
        title: 'Life Below Water Indicator 14.a',
        prompt: 'Life Below Water Indicator 14.a',
        multi: false,
        indicators: [
          '14.a.1 Proportion of total research budget allocated to research in the field of marine technology',
        ],
      },
      {
        value: '14.b Provide access for small-scale artisanal fishers to marine resources and markets.',
        title: 'Life Below Water Indicator 14.b',
        prompt: 'Life Below Water Indicator 14.b',
        multi: false,
        indicators: [
          '14.b.1 Degree of application of a legal/regulatory/ policy/institutional framework which recognizes and protects access rights for small-scale fisheries',
        ],
      },
      {
        value: '14.c Enhance the conservation and sustainable use of oceans and their resources by implementing international law as reflected in the United Nations Convention on the Law of the Sea, which provides the legal framework for the conservation and sustainable use of oceans and their resources, as recalled in paragraph 158 of "The future we want"',
        title: 'Life Below Water Indicator 14.c',
        prompt: 'Life Below Water Indicator 14.c',
        multi: false,
        indicators: [
          '14.c.1 Number of countries making progress in ratifying, accepting and implementing through legal, policy and institutional frameworks, ocean-related instruments that implement international law, as reflected in the United Nation Convention on the Law of the Sea, for the conservation and sustainable use of the oceans and their resources',
        ],
      },
    ],
  },
  {
    agenda: 'Life On Land',
    field: 'sdg_life_on_land',
    title: 'SDG 15 Life on Land Description',
    prompt: 'Life on Land Description',
    multi: true,
    targets: [
      {
        value: '15.1 By 2020, ensure the conservation, restoration and sustainable use of terrestrial and inland freshwater ecosystems and their services, in particular forests, wetlands, mountains and drylands, in line with obligations under international agreements.',
        title: 'SDG 15 Life on Land Indicator 15.1',
        prompt: 'Life on Land Indicator 15.1',
        multi: true,
        indicators: [
          '15.1.1 Forest area as a proportion of total land area',
          '15.1.2 Proportion of important sites for terrestrial and freshwater biodiversity that are covered by protected areas, by ecosystem type',
        ],
      },
      {
        value: '15.2 By 2020, promote the implementation of sustainable management of all types of forests, halt deforestation, restore degraded forests and substantially increase afforestation and reforestation globally.',
        title: 'Life on Land Indicator 15.2',
        prompt: 'Life on Land Indicator 15.2',
        multi: false,
        indicators: [
          '15.2.1 Progress towards sustainable forest management',
        ],
      },
      {
        value: '15.3 By 2020, combat desertification, restore degraded land and soil, including land affected by desertification, drought and floods, and strive to achieve a land-degradation-neutral world.',
        title: 'Life on Land Indicator 15.3',
        prompt: 'Life on Land Indicator 15.3',
        multi: false,
        indicators: [
          '15.3.1 Proportion of land that is degraded over total land area',
        ],
      },
      {
        value: '15.4 By 2030, ensure the conservation of mountain ecosystems, including their biodiversity, in order to enhance their capacity to provide benefits that are essential for sustainable development.',
        title: 'Life on Land Indicator 15.4',
        prompt: 'Life on Land Indicator 15.4',
        multi: true,
        indicators: [
          '15.4.1 Coverage by protected areas of important sites for mountain biodiversity',
          '15.4.2 Mountain Green Cover Index',
        ],
      },
      {
        value: '15.5 Take urgent and significant action to reduce the degradation of natural habitats, halt the loss of biodiversity, and, by 2020, protect and prevent the extinction of threatened species.',
        title: 'Life on Land Indicator 15.5',
        prompt: 'Life on Land Indicator 15.5',
        multi: false,
        indicators: [
          '15.5.1 Red List Index',
        ],
      },
      {
        value: '15.6 Promote fair and equitable sharing of the benefits arising from the utilization of genetic resources and promote appropriate access to such resources, as internationally agreed.',
        title: 'Life on Land Indicator 15.6',
        prompt: 'Life on Land Indicator 15.6',
        multi: false,
        indicators: [
          '15.6.1 Number of countries that have adopted legislative, administrative and policy frameworks to ensure fair and equitable sharing of benefits',
        ],
      },
      {
        value: '15.7 Take urgent action to end poaching and trafficking of protected species of flora and fauna and address both demand and supply of illegal wildlife products.',
        title: 'Life on Land Indicator 15.7',
        prompt: 'Life on Land Indicator 15.7',
        multi: false,
        indicators: [
          '15.7.1 Proportion of traded wildlife that was poached or illicitly trafficked',
        ],
      },
      {
        value: '15.8 By 2020, introduce measures to prevent the introduction and significantly reduce the impact of invasive alien species on land and water ecosystems and control or eradicate the priority species.',
        title: 'Life on Land Indicator 15.8',
        prompt: 'Life on Land Indicator 15.8',
        multi: false,
        indicators: [
          '15.8.1 Proportion of countries adopting relevant national legislation and adequately resourcing the prevention or control of invasive alien species',
        ],
      },
      {
        value: '15.9 By 2020, integrate ecosystem and biodiversity values into national and local planning, development processes, poverty reduction strategies and accounts.',
        title: 'Life on Land Indicator 15.9',
        prompt: 'Life on Land Indicator 15.9',
        multi: false,
        indicators: [
          '15.9.1 (a) Number of countries that have established national targets in accordance with or similar to Aichi Biodiversity Target 2 of the Strategic Plan for Biodiversity 2011-2020 in their national biodiversity strategy and action plans and the progress reported towards these targets; and (b) integration of biodiversity into national accounting and reporting systems, defined as implementation of the System of Environmental-Economic Accounting',
        ],
      },
      {
        value: '15. a Mobilize and significantly increase financial resources from all sources to conserve and sustainable use biodiversity and ecosystems.',
        title: 'Life on Land Indicator 15.a',
        prompt: 'Life on Land Indicator 15.a',
        multi: false,
        indicators: [
          '15.a.1 (a) Official development assistance on conservation and sustainable use of biodiversity; and (b) revenue generated and finance mobilized from biodiversity-relevant economic instruments',
        ],
      },
      {
        value: '15.b Mobilize significant resources from all sources and at all levels to finance sustainable forest management and provide adequate incentives to developing countries to advance such management, including for conservation and reforestation.',
        title: 'Life on Land Indicator 15.b',
        prompt: 'Life on Land Indicator 15.b',
        multi: false,
        indicators: [
          '15.b.1 (a) Official development assistance on conservation and sustainable use of biodiversity; and (b) revenue generated and finance mobilized from biodiversity-relevant economic instruments',
        ],
      },
    ],
  },
  {
    agenda: 'Peace, Justice, and Strong Institutions',
    field: 'sdg_peace_justice',
    title: 'SDG 16 Peace, Justice and Strong Institutions Description',
    prompt: 'Peace, Justice and Strong Institutions Description',
    multi: true,
    targets: [
      {
        value: '16.1 Significantly reduce all forms of violence and related death rates everywhere.',
        title: 'SDG 16 Peace, Justice and Strong Institutions Indicator 16.1',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.1',
        multi: true,
        indicators: [
          '16.1.1 Number of victims of intentional homicide per 100,000 population, by sex and age',
          '16.1.2 Conflict-related deaths per 100,000 population, by sex, age and cause',
          '16.1.3 Proportion of population subjected to (a) physical violence, (b) psychological violence and (c) sexual violence in the previous 12 months',
          '16.1.4 Proportion of people that feel safe walking alone around the area they live',
        ],
      },
      {
        value: '16.2 End abuse, exploitations, trafficking and all forms of violence against and torture of children.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.2',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.2',
        multi: true,
        indicators: [
          '16.2.1 Percentage of children aged 1-17 years who experienced any physical punishment and/or psychological aggression by caregivers in the past month',
          '16.2.2 Number of victims of human trafficking per 100,000 population, by sex, age group and form of exploitation',
          '16.2.3 Proportion of young women and men aged 18-29 years who experienced sexual violence by age 18',
        ],
      },
      {
        value: '16.3 Promote the rule of law at the national and international levels and ensure equal access to justice for all.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.3',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.3',
        multi: true,
        indicators: [
          '16.3.1 Proportion of victims of violence in the previous 12 months who reported their victimization to competent authorities or other officially recognized conflict resolution mechanisms',
          '16.3.2 Unsentenced detainees as a proportion of overall prison population',
          '16.3.3 Proportion of the population who have experienced a dispute in the past two years and who accessed a formal or informal dispute resolution mechanism, by type of mechanism',
        ],
      },
      {
        value: '16.4 By 2030, significantly reduce illicit financial and arms flows, strengthen the recovery and return of stolen assets and combat all forms of organized crime.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.4',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.4',
        multi: true,
        indicators: [
          '16.4.1 Total value of inward and outward illicit financial flows (in current United States dollars)',
          '16.4.2 Proportion of seized, found or surrendered arms whose illicit origin or context has been traced or established by a competent authority in line with international instruments',
        ],
      },
      {
        value: '16.5 Substantially reduce corruption and bribery in all their forms.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.5',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.5',
        multi: true,
        indicators: [
          '16.5.1 Proportion of persons who had at least one contact with a public official and who paid a bribe to a public official, or were asked for a bribe by those public officials, during the previous 12 months',
          '16.5.2 Proportion of businesses that had at least one contact with a public official and that paid a bribe to a public official, or were asked for a bribe by those public officials during the previous 12 months',
        ],
      },
      {
        value: '16.6 Develop effective, accountable and transparent institutions at all levels.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.6',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.6',
        multi: true,
        indicators: [
          '16.6.1 Primary government expenditures as a proportion of original approved budget, by sector (or by budget codes or similar)',
        ],
      },
      {
        value: '16.7 Ensure responsive, inclusive, participatory and representative decision-making at all levels.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.7',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.7',
        multi: true,
        indicators: [
          '16.7.1 Proportions of positions in national and local institutions, including (a) the legislatures; (b) the public service; and (c) the judiciary, compared to national distributions, by sex, age, persons with disabilities and population groups',
          '16.7.2 Proportion of population who believe decision-making is inclusive and responsive, by sex, age, disability and population group',
        ],
      },
      {
        value: '16.8 Broaden and strengthen the participation of developing countries in the institutions of global governance.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.8',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.8',
        multi: false,
        indicators: [
          '16.8.1 Proportion of members and voting rights of developing countries in international organizations',
        ],
      },
      {
        value: '16.9 By 2030, provide legal identity for all, including birth registration.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.9',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.9',
        multi: false,
        indicators: [
          '16.9.1 Proportion of children under 5 years of age whose births have been registered with a civil authority, by age',
        ],
      },
      {
        value: '16.10 Ensure public access to information and protect fundamental freedoms, in accordance with national legislation and international agreements.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.10',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.10',
        multi: true,
        indicators: [
          '16.10.1 Number of verified cases of killing, kidnapping, enforced disappearance, arbitrary detention and torture of journalists, associated media personnel, trade unionists and human rights advocates in the previous 12 months',
          '16.10.2 Number of countries that adopt and implement constitutional, statutory and/or policy guarantees for public access to information',
        ],
      },
      {
        value: '16.a Strengthen relevant national institutions, including through international cooperation, for building capacity at all levels, in particular in developing countries, to prevent violence and combat terrorism and crime.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.a',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.a',
        multi: false,
        indicators: [
          '16.a.1 Existence of independent national human rights institutions in compliance with the Paris Principles',
        ],
      },
      {
        value: '16.b Promote and enforce non- discriminatory laws and policies for sustainable development.',
        title: 'Peace, Justice and Strong Institutions Indicator 16.b',
        prompt: 'Peace, Justice and Strong Institutions Indicator 16.b',
        multi: false,
        indicators: [
          '16.b.1 Proportion of population reporting having personally felt discriminated against or harassed in the previous 12 months on the basis of a ground of discrimination prohibited under international human rights law',
        ],
      },
    ],
  },
  {
    agenda: 'Partnerships for the Goals',
    field: 'sdg_partnerships',
    title: 'SDG 17 Partnership for the Goal Description',
    prompt: 'Partnership for the Goal Description',
    multi: true,
    targets: [
      {
        value: '17.1 Strengthen domestic resource mobilization, including through international support to developing countries, to improve domestic capacity for tax and other revenue collection.',
        title: 'SDG 17 Partnership for the Goal Indicator 17.1',
        prompt: 'Partnership for the Goal Indicator 17.1',
        multi: true,
        indicators: [
          '17.1.1 Total government revenue as a proportion of GDP, by source',
          '17.1.2 Proportion of domestic budget funded by domestic taxes',
        ],
      },
      {
        value: '17.2 Developed countries to implement fully their official development assistance commitments, including the commitment by many developed countries to achieve the target of 0.7 per cent of ODA/GNI to developing countries, and 0.15 to 0.20 per cent of ODA/GNI to least developed countries; ODA providers are encouraged to consider setting a target to provide at least 0.20 per cent of ODA/GNI to least developed countries.',
        title: 'Partnership for the Goal Indicator 17.2',
        prompt: 'Partnership for the Goal Indicator 17.2',
        multi: false,
        indicators: [
          "17.2.1 Net official development assistance, total and to least developed countries, as a proportion of the Organization for Economic Cooperation and Development (OECD) Development Assistance Committee donors' gross national income (GNI)",
        ],
      },
      {
        value: '17.3 Mobilize additional financial resources for developing countries from multiple sources.',
        title: 'Partnership for the Goal Indicator 17.3',
        prompt: 'Partnership for the Goal Indicator 17.3',
        multi: false,
        indicators: [
          '17.3.1 Foreign direct investments (FDI), official development assistance and South-South Cooperation as a proportion of total domestic budget',
          '17.3.2 Volume of remittances (in United States dollars) as a proportion of total GDP',
        ],
      },
      {
        value: '17.4 Assist developing countries in attaining long-term debt sustainability through coordinated policies aimed at fostering debt financing, debt relief and debt restructuring, as appropriate, and address the external debt of highly indebted poor countries to reduce debt distress.',
        title: 'Partnership for the Goal Indicator 17.4',
        prompt: 'Partnership for the Goal Indicator 17.4',
        multi: false,
        indicators: [
          '17.4.1 Debt service as a proportion of exports of goods and services',
        ],
      },
      {
        value: '17.5 Adopt and implement investment promotion regimes for least developed countries.',
        title: 'Partnership for the Goal Indicator 17.5',
        prompt: 'Partnership for the Goal Indicator 17.5',
        multi: false,
        indicators: [
          '17.5.1 Number of countries that adopt and implement investment promotion regimes for least developed countries',
        ],
      },
      {
        value: '17.6 Enhance North-South, South-South and triangular regional and international cooperation on and access to science, technology and innovation and enhance knowledge sharing on mutually agreed terms, including through improved coordination among existing mechanisms, in particular at the United Nations level, and through a global technology facilitation mechanism.',
        title: 'Partnership for the Goal Indicator 17.6',
        prompt: 'Partnership for the Goal Indicator 17.6',
        multi: false,
        indicators: [
          '17.6.1 Fixed Internet broadband subscriptions per 100 inhabitants, by speed',
        ],
      },
      {
        value: '17.7 Promote the development, transfer, dissemination and diffusion of environmentally sound technologies to developing countries on favourable terms, including on concessional and preferential terms, as mutually agreed.',
        title: 'Partnership for the Goal Indicator 17.7',
        prompt: 'Partnership for the Goal Indicator 17.7',
        multi: false,
        indicators: [
          '17.7.1 Total amount of approved funding for developing countries to promote the development, transfer, dissemination and diffusion of environmentally sound technologies',
        ],
      },
      {
        value: '17.8 Fully operationalize the technology bank and science, technology and innovation capacity-building mechanism for least developed countries by 2017 and enhance the use of enabling technology, in particular information and communications technology.',
        title: 'Partnership for the Goal Indicator 17.8',
        prompt: 'Partnership for the Goal Indicator 17.8',
        multi: false,
        indicators: [
          '17.8.1 Proportion of individuals using the Internet',
        ],
      },
      {
        value: '17.9 Enhance international support for implementing effective and targeted capacity-building in developing countries to support national plans to implement all the sustainable development goals, including through North-South, South-South and triangular cooperation.',
        title: 'Partnership for the Goal Indicator 17.9',
        prompt: 'Partnership for the Goal Indicator 17.9',
        multi: false,
        indicators: [
          '17.9.1 Dollar value of financial and technical assistance (including through North-South, South-South and triangular cooperation) committed to developing countries',
        ],
      },
      {
        value: '17.10 Promote a universal, rules-based, open, non-discriminatory and equitable multilateral trading system under the World Trade Organization, including through the conclusion of negotiations under its Doha Development Agenda.',
        title: 'Partnership for the Goal Indicator 17.10',
        prompt: 'Partnership for the Goal Indicator 17.10',
        multi: false,
        indicators: [
          '17.10.1 Worldwide weighted tariff-average',
        ],
      },
      {
        value: "17.11 Significantly increase the exports of developing countries, in particular with a view to doubling the least developed countries' share of global exports by 2020.",
        title: 'Partnership for the Goal Indicator 17.11',
        prompt: 'Partnership for the Goal Indicator 17.11',
        multi: false,
        indicators: [
          "17.11.1 Developing countries' and least developed countries' share of global exports",
        ],
      },
      {
        value: '17.12 Realize timely implementation of duty-free and quota-free market access on a lasting basis for all least developed countries, consistent with World Trade Organization decisions, including by ensuring that preferential rules of origin applicable to imports from least developed countries are transparent and simple, and contribute to facilitating market access.',
        title: 'Partnership for the Goal Indicator 17.12',
        prompt: 'Partnership for the Goal Indicator 17.12',
        multi: false,
        indicators: [
          '17.12.1 Weighted average tariffs faced by developing countries, least developed countries and small island developing States',
        ],
      },
      {
        value: '17.13 Enhance global macroeconomic stability, including through policy coordination and policy coherence.',
        title: 'Partnership for the Goal Indicator 17.13',
        prompt: 'Partnership for the Goal Indicator 17.13',
        multi: false,
        indicators: [
          '17.13.1 Macroeconomic Dashboard',
        ],
      },
      {
        value: '17.14 Enhance policy coherence for sustainable development',
        title: 'Partnership for the Goal Indicator 17.14',
        prompt: 'Partnership for the Goal Indicator 17.14',
        multi: false,
        indicators: [
          '17.14.1 Number of countries with mechanisms in place to enhance policy coherence of sustainable development',
        ],
      },
      {
        value: "17.15 Respect each country's policy space and leadership to establish and implement policies for poverty eradication and sustainable development.",
        title: 'Partnership for the Goal Indicator 17.15',
        prompt: 'Partnership for the Goal Indicator 17.15',
        multi: false,
        indicators: [
          '17.15.1 Extent of use of country-owned results frameworks and planning tools by providers of development cooperation',
        ],
      },
      {
        value: '17.16 Enhance the global partnership for sustainable development, complemented by multi-stakeholder partnerships that mobilize and share knowledge, expertise, technology and financial resources, to support the achievement of the sustainable development goals in all countries, in particular developing countries.',
        title: 'Partnership for the Goal Indicator 17.16',
        prompt: 'Partnership for the Goal Indicator 17.16',
        multi: false,
        indicators: [
          '17.16.1 Number of countries reporting progress in multi-stakeholder development effectiveness monitoring frameworks that support the achievement of the sustainable development goals',
        ],
      },
      {
        value: '17.17 Encourage and promote effective public, public-private and civil society partnerships, building on the experience and resources strategies of partnerships.',
        title: 'Partnership for the Goal Indicator 17.17',
        prompt: 'Partnership for the Goal Indicator 17.17',
        multi: false,
        indicators: [
          '17.17.1 Amount in United States dollars committed to public-private partnerships for infrastructure',
        ],
      },
      {
        value: '17.18 By 2020, enhance capacity-building support to developing countries, including for least developed countries and small island developing States, to increase significantly the availability of high- quality, timely and reliable data disaggregated by income, gender, age, race, ethnicity, migration status, disability, geographic location and other characteristics relevant in national contexts.',
        title: 'Partnership for the Goal Indicator 17.18',
        prompt: 'Partnership for the Goal Indicator 17.18',
        multi: true,
        indicators: [
          '17.18.1 Statistical capacity indicator for Sustainable Development Goal monitoring',
          '17.18.2 Number of countries that have national statistical legislation that complies with the Fundamental Principles of Official Statistics',
          '17.18.3 Number of countries with a national statistical plan that is fully funded and under implementation, by source of funding',
        ],
      },
      {
        value: '17.19 By 2030, build on existing initiatives to develop measurements of progress on sustainable development that complement gross domestic product, and support statistical capacity-building in developing countries.',
        title: 'Partnership for the Goal Indicator 17.19',
        prompt: 'Partnership for the Goal Indicator 17.19',
        multi: true,
        indicators: [
          '17.19.1 Dollar value of all resources made available to strengthen statistical capacity in developing countries',
          '17.19.2 Proportion of countries that (a) have conducted at least one population and housing census in the last 10 years; and (b) have achieved 100 per cent birth registration and 80 per cent death registration',
        ],
      },
    ],
  },
  {
    agenda: 'Waray Culture and the Arts',
    field: 'waray_culture',
    title: 'Waray Culture and the Arts Description',
    prompt: 'Waray Culture and the Arts Description',
    multi: true,
    targets: [
      {
        value: '1.1 By 2030, eradicate extreme poverty for all people everywhere, currently measured as people living on less than $1.25 a day',
        title: 'Waray Culture and the Arts Indicator 1.1',
        prompt: 'Waray Culture and the Arts Indicator 1.1',
        multi: false,
        indicators: [
          '1.1.1 Proportion of the population living below the international poverty line by sex, age, employment status and geographic location (urban/rural)',
        ],
      },
      {
        value: '1.2 By 2030, reduce at least by half the proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions.',
        title: 'Waray Culture and the Arts Indicator 1.2',
        prompt: 'Waray Culture and the Arts Indicator 1.2',
        multi: true,
        indicators: [
          '1.2.1 Proportion of population living below the national poverty line, by sex and age',
          '1.2.2 Proportion of men, women and children of all ages living in poverty in all its dimensions according to national definitions',
        ],
      },
      {
        value: '1.3 Implement nationally appropriate social protection systems and measures for all, including floors, and by 2030 achieve substantial coverage of the poor and the vulnerable.',
        title: 'Waray Culture and the Arts Indicator 1.3',
        prompt: 'Waray Culture and the Arts Indicator 1.3',
        multi: false,
        indicators: [
          '1.3.1 Proportion of population covered by social protection floors/systems, by sex, distinguishing children, unemployed persons, older persons, persons with disabilities, pregnant women, newborns, work injury victims, and the poor and the vulnerable',
        ],
      },
      {
        value: '1.4 By 2030, ensure that all men and women, in particular the poor and the vulnerable, have equal rights to economic resources, as well as access to basic services, ownership and control over land and other forms of property, inheritance, natural resources, appropriate new technology and financial services, including microfinance.',
        title: 'Waray Culture and the Arts Indicator 1.4',
        prompt: 'Waray Culture and the Arts Indicator 1.4',
        multi: true,
        indicators: [
          '1.4.1 Proportion of population living in households with access to basic services',
          '1.4.2 Proportion of total adult population with secure tenure rights to land, (a) with legally recognized documentation, and (b) who perceive their rights to land as secure, by sex and type of tenure',
        ],
      },
      {
        value: '1.5 By 2030, build the resilience of the poor and those in vulnerable situations and reduce their exposure and vulnerability to climate-related extreme events and other economic, social and environmental shocks and disasters',
        title: 'Waray Culture and the Arts Indicator 1.5',
        prompt: 'Waray Culture and the Arts Indicator 1.5',
        multi: true,
        indicators: [
          '1.5.1 Number of deaths, missing persons and directly affected persons attributed to disasters per 100,000 population',
          '1.5.2 Direct disaster economic loss in relation to global gross domestic product (GDP)',
          '1.5.3 Number of countries that adopt and implement national disaster risk reduction strategies in line with the Sendai Framework for Disaster Risk Reduction 2015-2030',
          '1.5.4 Proportion of local governments that adopt and implement local disaster risk reduction strategies in line with national disaster risk reduction strategies',
        ],
      },
      {
        value: '1.a Ensure significant mobilization of resources from a variety of sources, including through enhanced development cooperation, in order to provide adequate and predictable means for developing countries, in particular least developed countries, to implement programmes and policies to end poverty in all its dimensions.',
        title: 'Waray Culture and the Arts Indicator 1.a',
        prompt: 'Waray Culture and the Arts Indicator 1.a',
        multi: true,
        indicators: [
          "1.a.1 Total official development assistance grants from all donors that focus on poverty reduction as a share of the recipient country's gross national income",
          '1.a.2 Proportion of total government spending on essential services (education, health and social protection)',
        ],
      },
      {
        value: '1.b Create sound policy frameworks at the national, regional and international levels, based on pro-poor and gender sensitive development strategies, to support accelerated investment in poverty eradication actions.',
        title: 'Waray Culture and the Arts Indicator 1.b',
        prompt: 'Waray Culture and the Arts Indicator 1.b',
        multi: true,
        indicators: [
          '1.b.1 Proportion of government recurrent and capital spending to sectors that disproportionately benefit women, the poor and vulnerable groups',
        ],
      },
    ],
  },
];

// Agenda values that reveal a target card, for the URDEA radio group's reset.
export const SDG_AGENDA_VALUES = SDG_AGENDAS.map(a => a.agenda);

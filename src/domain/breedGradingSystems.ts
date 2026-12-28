import type { Breed, BreedGradingSystem, BreedVisualProfile, GradingSystemKey } from './types';

/**
 * Official breed-specific grading systems reflecting how Kenya Stud Book (KSB / KLBA),
 * breed societies (BCBS, Sahiwal Society, DGAK), DRSK, KAGRC, and KALRO classify and
 * grade different livestock types differently.
 */
export const BREED_GRADING_SYSTEMS: Record<GradingSystemKey, BreedGradingSystem> = {
  dairy_blood_fraction: {
    key: 'dairy_blood_fraction',
    name: 'Dairy Blood-Fraction & DRSK Grading',
    shortLabel: 'Dairy Fraction (DRSK)',
    registryBody: 'KSB Dairy Herd Book · Dairy Recording Service of Kenya (DRSK)',
    notificationWindow: 'Prompt birth notification with permanent ear tag & AI / sire certificate.',
    milkRecordingNote: 'Eligible — DRSK tracks 305-day lactation yield, butterfat %, and protein %.',
    keyTraits: [
      'Generational blood-purity progression (G0 → 50% → 75% → 87.5% → ≥93.75% Pedigree)',
      'Udder attachment, teat placement, dairy wedge frame, and feet/legs linear score',
      'Milk yield volume (Friesian, Gyrolando) or butterfat/protein solids (Jersey, Guernsey, Ayrshire)',
    ],
    disqualifiers: [
      'Missing AI receipt or unverified Pedigree sire for upgrading above Foundation',
      'Severe udder breakdown, extra teats affecting milking, or hereditary jaw defects',
      'Wrong coat pigmentation outside the breed society standard',
    ],
    stages: [
      { tier: 'G0 / Pool', bloodFraction: '<50%', label: 'Commercial Base', rule: 'Local or unrecorded cow showing dairy type.', gate: 'Herd prefix + ear tag' },
      { tier: 'F1 · Grade C', bloodFraction: '50%', label: 'Foundation Entry', rule: 'G0 dam × registered Pedigree dairy sire.', gate: 'AI/service receipt + inspection' },
      { tier: 'F2 · Grade B', bloodFraction: '75%', label: 'Intermediate', rule: 'F1 (50%) female × Pedigree dairy sire.', gate: 'Verified lineage + dairy frame check' },
      { tier: 'F3 · Grade A', bloodFraction: '87.5%', label: 'Appendix / Purebred', rule: 'F2 (75%) female × Pedigree dairy sire.', gate: 'Linear udder score + DRSK record' },
      { tier: 'Pedigree', bloodFraction: '≥93.75%', label: 'Full Herd Book', rule: 'F3+ or Pedigree × Pedigree mating.', gate: 'Full Stud Book certificate & DRSK' },
    ],
    crossingRules: [
      { dam: 'Pool / G0', sire: 'Pedigree Dairy Sire', result: 'Foundation (F1 · 50%)', note: 'Requires physical inspection' },
      { dam: 'Foundation (F1)', sire: 'Foundation', result: 'Foundation', note: 'Maintains Foundation status' },
      { dam: 'Foundation (F1/F2)', sire: 'Pedigree Dairy Sire', result: 'Purebred (F3 · 87.5%)', note: 'Verified AI / sire line' },
      { dam: 'Purebred (F3)', sire: 'Pedigree Dairy Sire', result: 'Pedigree (≥93.75%)', note: 'Full Pedigree + DRSK eligible' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Direct Stud Book entry' },
    ],
  },

  boran_beef_society: {
    key: 'boran_beef_society',
    name: 'BCBS Kenya Boran Stud Book',
    shortLabel: 'Boran 30-Day Rule',
    registryBody: 'Boran Cattle Breeders’ Society of Kenya (BCBS) · KSB',
    notificationWindow: 'Strict 30 days from the end of the birth month — late births cannot be registered.',
    milkRecordingNote: 'Excluded — specialized beef breed (evaluated on growth, carcass, and hardiness).',
    keyTraits: [
      'True Improved Kenya Boran hump placement, deep muscling, and balanced rump',
      'Loose pigmented skin, tick/heat resilience, and accepted coat (white, grey, fawn, or red)',
      'Weaning (205-day) and yearling growth efficiency plus maternal fertility',
    ],
    disqualifiers: [
      'Birth notification received later than 30 days after the end of birth month',
      'Solid black coat, non-pigmented skin, or noticeable exotic crossbred traits',
      'Weak legs/hooves, bad sheath/navel conformation, or poor temperament',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Commercial', label: 'Commercial Boran', rule: 'Unrecorded ranch Boran showing breed traits.', gate: 'Registered prefix + brand/tag' },
      { tier: 'Foundation', bloodFraction: 'BCBS Entry', label: 'Foundation Register', rule: 'Passed strict BCBS visual & conformation inspection.', gate: '30-day birth rule + inspector pass' },
      { tier: 'Purebred', bloodFraction: 'Appendix', label: 'Appendix / Purebred', rule: 'Foundation dam × Pedigree Boran sire.', gate: 'Documented BCBS sire line' },
      { tier: 'Pedigree', bloodFraction: 'Full Pure', label: 'Stud Book Pedigree', rule: 'Appendix+ × Pedigree or Pedigree × Pedigree.', gate: 'Full BCBS Pedigree certificate' },
    ],
    crossingRules: [
      { dam: 'Commercial / Pool', sire: 'Pedigree Boran Sire', result: 'Foundation', note: 'BCBS visual inspection mandatory' },
      { dam: 'Foundation', sire: 'Foundation', result: 'Foundation', note: '30-day birth notification applies' },
      { dam: 'Foundation', sire: 'Pedigree Boran Sire', result: 'Purebred (Appendix)', note: 'Sire DNA/service verification' },
      { dam: 'Purebred', sire: 'Pedigree Boran Sire', result: 'Pedigree', note: 'Full Improved Kenya Boran status' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: '30-day birth rule strictly enforced' },
    ],
  },

  sahiwal_tropical_dual: {
    key: 'sahiwal_tropical_dual',
    name: 'Sahiwal & Tropical Dual-Purpose Track',
    shortLabel: 'Tropical Dual (30-Day)',
    registryBody: 'Sahiwal Breeders’ Society · KAGRC · KSB',
    notificationWindow: 'Strict 30 days from the end of the birth month for Sahiwal calves.',
    milkRecordingNote: 'Eligible — DRSK milk yield & butterfat % recorded alongside beef growth traits.',
    keyTraits: [
      'Balanced milk yield with high butterfat under semi-arid / coastal heat',
      'Strong Zebu adaptation: loose reddish-brown/mahogany skin, drooping ears, tick resistance',
      'Calving ease, regular fertility interval, and sturdy calf beef growth',
    ],
    disqualifiers: [
      'Missed 30-day birth notification deadline (Sahiwal stud calves)',
      'Heavy exotic dilution losing heat/tick tolerance and tropical breed character',
      'Poor udder support, inverted/blind teats, or reproductive defects',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Base', label: 'Tropical Entry', rule: 'Unrecorded Sahiwal/composite showing dual traits.', gate: 'Ear tag + herd prefix' },
      { tier: 'Foundation', bloodFraction: '50–75%', label: 'Foundation Dual', rule: 'Pool × Pedigree tropical sire or inspected entry.', gate: '30-day rule + physical inspection' },
      { tier: 'Purebred', bloodFraction: '75–87.5%', label: 'Appendix / Purebred', rule: 'Foundation × Pedigree sire with service record.', gate: 'Dual milk + growth recording' },
      { tier: 'Pedigree', bloodFraction: 'Full Stud', label: 'Stud Book Pedigree', rule: 'Purebred × Pedigree or Pedigree × Pedigree.', gate: 'Full Stud Book Pedigree issued' },
    ],
    crossingRules: [
      { dam: 'Pool', sire: 'Pedigree Sire', result: 'Foundation', note: '30-day notification for Sahiwal' },
      { dam: 'Foundation', sire: 'Foundation', result: 'Foundation', note: 'Conformation check required' },
      { dam: 'Foundation', sire: 'Pedigree Sire', result: 'Purebred', note: 'DRSK milk/butterfat encouraged' },
      { dam: 'Purebred', sire: 'Pedigree Sire', result: 'Pedigree', note: 'Balanced milk & beef index' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Stud Book certified' },
    ],
  },

  continental_british_beef: {
    key: 'continental_british_beef',
    name: 'Beef Performance & Carcass Grading',
    shortLabel: 'Beef Performance',
    registryBody: 'Beef Breed Societies · Kenya Stud Book (KSB)',
    notificationWindow: 'Birth notification with birth weight recorded shortly after calving.',
    milkRecordingNote: 'Excluded — terminal/maternal beef breed (evaluated on weight, muscling, and marbling).',
    keyTraits: [
      '200-day weaning weight, 400-day yearling weight, and feed-to-beef conversion',
      'Breed signature: marbling (Angus), dressing % (Limousine), double-muscling (Piemontese), white face (Hereford), frame (Charolais), hump/heat (Brahman)',
      'Structural leg soundness, calving ease, and polled/horn & coat purity',
    ],
    disqualifiers: [
      'Unverified terminal-sire lineage when seeking Purebred or Pedigree entry',
      'Severe leg/claw deformities, over-muscled dystocia risk, or bad temperament',
      'Off-type coat/white-face deviations from breed society standards',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: '<50%', label: 'Commercial Beef', rule: 'Beef cross or unrecorded stock of matching type.', gate: 'Permanent ear tag + weight log' },
      { tier: 'Foundation', bloodFraction: '50–75%', label: 'Foundation Beef', rule: 'Pool × Pedigree beef sire after inspection.', gate: 'Birth & weaning weight logged' },
      { tier: 'Purebred', bloodFraction: '87.5%', label: 'Appendix / Purebred', rule: 'Foundation × Pedigree sire with carcass/frame pass.', gate: 'Inspector muscling & frame check' },
      { tier: 'Pedigree', bloodFraction: 'Full Pure', label: 'Full Pedigree', rule: 'Purebred × Pedigree or Pedigree × Pedigree.', gate: 'Full Beef Stud Book certificate' },
    ],
    crossingRules: [
      { dam: 'Pool / Commercial', sire: 'Pedigree Beef Sire', result: 'Foundation', note: 'Log birth weight & ear tag' },
      { dam: 'Foundation', sire: 'Foundation', result: 'Foundation', note: 'Performance weights tracked' },
      { dam: 'Foundation', sire: 'Pedigree Beef Sire', result: 'Purebred', note: 'Conformation & muscling pass' },
      { dam: 'Purebred', sire: 'Pedigree Beef Sire', result: 'Pedigree', note: 'Full Herd Book beef pedigree' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Terminal/maternal sire eligible' },
    ],
  },

  composite_beef: {
    key: 'composite_beef',
    name: 'Stabilized 3/8 : 5/8 Composite Grading',
    shortLabel: 'Composite (3/8 : 5/8)',
    registryBody: 'Composite Beef Societies (Santa Gertrudis / Brangus) · KSB',
    notificationWindow: 'Birth notification including verified Bos indicus & Bos taurus parent fractions.',
    milkRecordingNote: 'Excluded — stabilized composite beef breed.',
    keyTraits: [
      'Exact stabilized breed ratio: 3/8 Brahman (37.5%) × 5/8 Shorthorn or Angus (62.5%)',
      'Combines tropical heat/tick resilience with high marbling and carcass yield',
      'Polledness (Brangus) or solid cherry-red coat (Santa Gertrudis) purity',
    ],
    disqualifiers: [
      'Parentage ratios drifting outside the approved 3/8 : 5/8 composite band',
      'Unrecorded base crosses missing Brahman/Shorthorn/Angus fraction proof',
      'Excessive white markings (Santa Gertrudis) or horns (registered Brangus)',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Unbalanced', label: 'Base Cross', rule: 'Unstabilized Brahman × Shorthorn/Angus cross.', gate: 'Document parent fractions' },
      { tier: 'Foundation', bloodFraction: 'F1 / F2', label: 'Composite Builder', rule: 'Intermediate step building toward 3/8 : 5/8 ratio.', gate: 'Verified sire/dam fractions' },
      { tier: 'Purebred', bloodFraction: '3/8 : 5/8', label: 'Stabilized Composite', rule: 'First stabilized generation hitting exact breed ratio.', gate: 'Breed ratio + inspection pass' },
      { tier: 'Pedigree', bloodFraction: 'Gen 2+ Pure', label: 'Registered Pedigree', rule: 'Stabilized × Stabilized composite parents.', gate: 'Full Composite Pedigree issued' },
    ],
    crossingRules: [
      { dam: 'Base Cross', sire: 'Registered Composite', result: 'Foundation', note: 'Fraction tracking required' },
      { dam: 'Foundation', sire: 'Foundation', result: 'Foundation', note: 'Adjust toward 3/8 : 5/8' },
      { dam: 'Foundation (adj.)', sire: 'Pedigree Composite', result: 'Purebred (3/8:5/8)', note: 'Ratio verified by KSB' },
      { dam: 'Purebred', sire: 'Pedigree Composite', result: 'Pedigree', note: 'Fixed composite purity' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Full composite status' },
    ],
  },

  european_dual_purpose: {
    key: 'european_dual_purpose',
    name: 'European Dual-Index (Milk & Beef)',
    shortLabel: 'Dual-Index (Milk+Beef)',
    registryBody: 'Dual-Purpose Breed Societies · DRSK · KSB',
    notificationWindow: 'Standard KSB birth notification with AI/sire receipt and ear tag.',
    milkRecordingNote: 'Eligible — DRSK records milk yield, protein/kappa-casein & fat alongside carcass growth.',
    keyTraits: [
      'Balanced dual index: milk volume + cheese-grade protein (Montbeliarde, Brown Swiss)',
      'Heavy-framed beef/cull-cow value & calf daily gain (Simmental, Fleckvieh, Red Poll)',
      'Strong legs/hooves, longevity, and high fertility in both grazing & zero-grazing',
    ],
    disqualifiers: [
      'Over-specialized extreme thin dairy or extreme poor-udder beef frame failing dual balance',
      'Missing verified sire/AI records for upgrade above Foundation',
      'Structural claw/hock weakness or mastitis-prone udder suspension',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: '<50%', label: 'Entry Stock', rule: 'Unrecorded cattle matching dual-purpose frame.', gate: 'Permanent ear tag + prefix' },
      { tier: 'Foundation', bloodFraction: '50%', label: 'Foundation Dual', rule: 'Pool × Pedigree dual-purpose sire.', gate: 'Inspection of frame & udder' },
      { tier: 'Purebred', bloodFraction: '75–87.5%', label: 'Appendix / Purebred', rule: 'Foundation × Pedigree sire with dual logs.', gate: 'DRSK milk + growth balance' },
      { tier: 'Pedigree', bloodFraction: '≥93.75%', label: 'Dual-Purpose Pedigree', rule: 'Purebred × Pedigree or Pedigree × Pedigree.', gate: 'Full Stud Book Pedigree' },
    ],
    crossingRules: [
      { dam: 'Pool', sire: 'Pedigree Dual Sire', result: 'Foundation (50%)', note: 'Balanced frame inspection' },
      { dam: 'Foundation', sire: 'Foundation', result: 'Foundation', note: 'Tracks dual performance' },
      { dam: 'Foundation', sire: 'Pedigree Dual Sire', result: 'Purebred (75–87.5%)', note: 'DRSK protein/milk logged' },
      { dam: 'Purebred', sire: 'Pedigree Dual Sire', result: 'Pedigree', note: 'Full dual-purpose Pedigree' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Eligible for stud breeding' },
    ],
  },

  heritage_sanga: {
    key: 'heritage_sanga',
    name: 'Heritage Conservation Register (Sanga)',
    shortLabel: 'Heritage Conservation',
    registryBody: 'East African Heritage / Sanga Register · KALRO · KSB',
    notificationWindow: 'Birth notification recording pastoral herd lineage and dam/sire tag.',
    milkRecordingNote: 'Eligible — traditional milk recording allowed alongside meat/conservation records.',
    keyTraits: [
      'Iconic long lyre-shaped horns, lean hardy frame, and deep-red/pied Sanga coat',
      'Conservation purity — preserves indigenous Ankole genetics against exotic dilution',
      'Drought resilience, long-distance trekking endurance, and disease resistance',
    ],
    disqualifiers: [
      'Crossbreeding with exotic Bos taurus breeds breaks conservation purity',
      'Deformed horn growth or unrecorded foreign sire entry into Pedigree lines',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Traditional', label: 'Base Indigenous', rule: 'Unrecorded pastoral Ankole meeting heritage type.', gate: 'Visual type check + tag' },
      { tier: 'Foundation', bloodFraction: 'Verified', label: 'Foundation Heritage', rule: 'Physically verified pure-type indigenous Sanga.', gate: 'KALRO/KSB conservation pass' },
      { tier: 'Purebred', bloodFraction: 'Gen 2+', label: 'Purebred Heritage', rule: 'Bred strictly within verified Ankole parents.', gate: 'No exotic blood verified' },
      { tier: 'Pedigree', bloodFraction: 'Conservation', label: 'Pedigree Line', rule: 'Multi-generation conserved Stud Book lineage.', gate: 'Full Heritage Pedigree issued' },
    ],
    crossingRules: [
      { dam: 'Traditional / Pool', sire: 'Verified Ankole Bull', result: 'Foundation Heritage', note: 'Must show zero exotic traits' },
      { dam: 'Foundation', sire: 'Foundation', result: 'Foundation', note: 'Conservation log maintained' },
      { dam: 'Foundation', sire: 'Pedigree Ankole Bull', result: 'Purebred Heritage', note: 'Maintains Sanga purity' },
      { dam: 'Purebred', sire: 'Pedigree Ankole Bull', result: 'Pedigree Conservation', note: 'No exotic top-crossing' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Full conservation certificate' },
    ],
  },

  dgak_goats: {
    key: 'dgak_goats',
    name: 'DGAK Small-Ruminant Grading-Up',
    shortLabel: 'DGAK Goats (F1–Pedigree)',
    registryBody: 'Dairy Goats Association of Kenya (DGAK) · KSB Small-Ruminant Register',
    notificationWindow: 'Active flock register entry with kidding date and registered buck service record.',
    milkRecordingNote: 'Dairy lines (Saanen, Toggenburg, Alpine, Anglo-Nubian) eligible; Boer/Galla meat lines excluded.',
    keyTraits: [
      'Generational upgrading of local East African does via registered bucks (50% → 75% → 87.5%)',
      'Clean udder symmetry, teat placement, jaw alignment, and straight pasterns',
      'Coat & ear purity per breed line (e.g., Swiss white Saanen, lop-eared Anglo-Nubian)',
    ],
    disqualifiers: [
      'Overshot or undershot jaw (hereditary malocclusion)',
      'Extra / supernumerary teats or pendulous split udder',
      'Cryptorchidism (one or missing testicle) in breeding bucks',
    ],
    stages: [
      { tier: 'G0 / Pool', bloodFraction: 'Local Doe', label: 'Base Indigenous', rule: 'Small East African / Galla foundation doe.', gate: 'Ear tag / tattoo in flock register' },
      { tier: 'F1', bloodFraction: '50%', label: 'Foundation Cross', rule: 'Local doe × registered purebred buck.', gate: 'Buck service slip + inspection' },
      { tier: 'F2', bloodFraction: '75%', label: 'Intermediate', rule: 'F1 doe × registered purebred buck.', gate: 'Jaw, teat & frame check' },
      { tier: 'F3', bloodFraction: '87.5%', label: 'Appendix / Purebred', rule: 'F2 doe × registered purebred buck.', gate: 'DGAK inspector scoring pass' },
      { tier: 'Pedigree', bloodFraction: '≥93.75%', label: 'Registered Pure', rule: 'F3+ × Pedigree or Pedigree × Pedigree.', gate: 'Full DGAK/KSB certificate' },
    ],
    crossingRules: [
      { dam: 'Local Doe (G0)', sire: 'Pedigree Buck', result: 'Foundation (F1 · 50%)', note: 'Record kidding in flock book' },
      { dam: 'Foundation (F1)', sire: 'Foundation', result: 'Foundation', note: 'Avoid inbreeding' },
      { dam: 'Foundation (F1/F2)', sire: 'Pedigree Buck', result: 'Purebred (F3 · 87.5%)', note: 'Check jaw & extra teats' },
      { dam: 'Purebred (F3)', sire: 'Pedigree Buck', result: 'Pedigree (≥93.75%)', note: 'DGAK inspection required' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Stud buck/doe eligible' },
    ],
  },

  ksb_sheep_flock: {
    key: 'ksb_sheep_flock',
    name: 'KSB Flock Register (Meat / Wool / Dual)',
    shortLabel: 'Sheep Flock Register',
    registryBody: 'Kenya Stud Book (KSB) Sheep Flock Register',
    notificationWindow: 'Lambing & ewe-ram mating logged inside the breeder’s active Flock Register.',
    milkRecordingNote: 'Excluded — sheep breeds are graded for meat, hair/wool quality, and hardiness.',
    keyTraits: [
      'Subtype-specific scoring: Meat Hair (Dorper, Red Maasai, BHP) vs Wool (Merino, Corriedale) vs Dual (Romney, Hampshire)',
      'Fleece micron uniformity & density (wool breeds) or shedding coat & loin muscle (Dorper)',
      'Teeth soundness, foot structure, fertility, and fat-deposit balance',
    ],
    disqualifiers: [
      'Overshot/undershot jaw or black wool fibres inside white Merino fleeces',
      'Poor leg/foot conformation or excessive woolliness on hair-meat Dorper lines',
      'Unrecorded ram service violating closed-flock breeding checks',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Commercial', label: 'Commercial Ewe', rule: 'Unrecorded flock ewe matching breed subtype.', gate: 'Ear tag in Flock Register' },
      { tier: 'Foundation', bloodFraction: '50%', label: 'Foundation Flock', rule: 'Commercial ewe × registered pedigree ram.', gate: 'Lambing record + type check' },
      { tier: 'Purebred', bloodFraction: '75–87.5%', label: 'Appendix / Purebred', rule: 'Foundation × pedigree ram across generations.', gate: 'Fleece or carcass score pass' },
      { tier: 'Pedigree', bloodFraction: 'Full Pure', label: 'Registered Ram/Ewe', rule: 'Purebred × pedigree or pedigree × pedigree.', gate: 'Full Flock Book Pedigree' },
    ],
    crossingRules: [
      { dam: 'Commercial Ewe', sire: 'Pedigree Ram', result: 'Foundation', note: 'Prevent rapid inbreeding' },
      { dam: 'Foundation Ewe', sire: 'Foundation Ram', result: 'Foundation', note: 'Active Flock Register required' },
      { dam: 'Foundation Ewe', sire: 'Pedigree Ram', result: 'Purebred', note: 'Fleece/meat standard check' },
      { dam: 'Purebred Ewe', sire: 'Pedigree Ram', result: 'Pedigree', note: 'Full KSB flock certification' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Approved stud ram line' },
    ],
  },

  ksb_swine_litter: {
    key: 'ksb_swine_litter',
    name: 'KSB Swine Litter-Based Herd Book',
    shortLabel: 'Swine Litter Book',
    registryBody: 'Kenya Stud Book (KSB) Swine Herd Book',
    notificationWindow: 'Whole-litter notification & ear-notching / tattooing shortly after farrowing.',
    milkRecordingNote: 'Excluded — pigs are graded on litter size, weaning growth, FCR, and pork/bacon conformation.',
    keyTraits: [
      'Prolificacy: born alive, weaned litter size, and mothering uniformity',
      'Growth rate, feed conversion ratio (FCR), backfat thickness, and body length',
      'Functional underline: minimum 12–14 sound, evenly spaced teats and strong pasterns',
    ],
    disqualifiers: [
      'Inverted (blind) nipples — immediate disqualification from breeding register',
      'Splay-leg, hernia, cryptorchidism, or weak/buckling pasterns',
      'Missing litter ear-notch/tattoo tying piglet back to registered farrowing date',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Commercial', label: 'Commercial Litter', rule: 'Unrecorded porker/baconer herd stock.', gate: 'Ear notch / tattoo ID' },
      { tier: 'Foundation', bloodFraction: 'Verified', label: 'Foundation Sow/Boar', rule: 'Litter inspected for underline & breed standard.', gate: 'Litter farrowing log + ID' },
      { tier: 'Purebred', bloodFraction: 'Gen 2+', label: 'Purebred Litter', rule: 'Both parents in swine register, no defects.', gate: 'Weaning weight & teat check' },
      { tier: 'Pedigree', bloodFraction: 'Full Herd', label: 'Pedigree Registered', rule: 'Traced herd-book sow × herd-book boar.', gate: 'Full Swine Pedigree issued' },
    ],
    crossingRules: [
      { dam: 'Commercial Sow', sire: 'Pedigree Boar', result: 'Foundation', note: 'Whole-litter notification' },
      { dam: 'Foundation Sow', sire: 'Foundation Boar', result: 'Foundation', note: 'Check inverted nipples' },
      { dam: 'Foundation Sow', sire: 'Pedigree Boar', result: 'Purebred', note: 'Weaning growth recorded' },
      { dam: 'Purebred Sow', sire: 'Pedigree Boar', result: 'Pedigree', note: 'No hereditary defects' },
      { dam: 'Pedigree', sire: 'Pedigree', result: 'Pedigree', note: 'Certified stud boar/sow' },
    ],
  },

  kalro_poultry_strain: {
    key: 'kalro_poultry_strain',
    name: 'KALRO Flock & Strain Classification',
    shortLabel: 'Poultry Flock Strain',
    registryBody: 'KALRO · Ministry of Agriculture Poultry Registry',
    notificationWindow: 'Batch/hatch flock registration with vaccination and source hatchery records.',
    milkRecordingNote: 'Excluded — poultry is classified by strain, egg lay rate, or meat FCR.',
    keyTraits: [
      'Strain classification rather than individual cattle-style sire/dam Stud Book',
      'Indigenous Kienyeji vs Improved Dual (KALRO KC1–KC3, Kuroiler, Rainbow Rooster) vs Layer/Broiler hybrids',
      'Plumage uniformity, biosecurity compliance, hatchability, and egg/meat performance',
    ],
    disqualifiers: [
      'Unverified hatchery source for claimed Certified Parent/Commercial hybrid stock',
      'Active flock biosecurity or vaccination record omissions',
    ],
    stages: [
      { tier: 'Pool', bloodFraction: 'Landrace', label: 'Indigenous Kienyeji', rule: 'Local hardy scavenging village flock.', gate: 'Batch/band flock ID' },
      { tier: 'Foundation', bloodFraction: 'Improved', label: 'Improved Dual-Purpose', rule: 'KALRO KC1–KC3, Kuroiler, or Rainbow Rooster.', gate: 'Verified chick source' },
      { tier: 'Purebred', bloodFraction: 'Hybrid', label: 'Commercial Layer/Broiler', rule: 'Certified Isa/Lohmann, Hy-Line, Cobb 500, or Ross.', gate: 'Hatchery + vaccine log' },
      { tier: 'Pedigree', bloodFraction: 'Breeder', label: 'Certified Parent Stock', rule: 'Licensed breeder/grandparent poultry line.', gate: 'Full biosecurity audit' },
    ],
    crossingRules: [
      { dam: 'Indigenous Flock', sire: 'Verified Flock', result: 'Pool (Kienyeji)', note: 'Tracked per batch/flock' },
      { dam: 'Improved Strain', sire: 'KALRO Certified', result: 'Foundation (Improved)', note: 'Hatchery certificate needed' },
      { dam: 'Parent Line', sire: 'Parent Line', result: 'Purebred (Hybrid)', note: 'Layer or Broiler line' },
      { dam: 'Grandparent', sire: 'Grandparent', result: 'Pedigree (Parent Stock)', note: 'Licensed hatchery only' },
    ],
  },
};

export function resolveGradingSystemKey(breed: Pick<Breed, 'name' | 'species' | 'purpose'>): GradingSystemKey {
  const n = breed.name.toLowerCase();
  if (breed.species === 'goat') return 'dgak_goats';
  if (breed.species === 'sheep') return 'ksb_sheep_flock';
  if (breed.species === 'pig') return 'ksb_swine_litter';
  if (breed.species === 'chicken') return 'kalro_poultry_strain';

  if (n.includes('boran')) return 'boran_beef_society';
  if (n.includes('sahiwal') || n.includes('magic')) return 'sahiwal_tropical_dual';
  if (n.includes('ankole')) return 'heritage_sanga';
  if (n.includes('santa gertrudis') || n.includes('brangus')) return 'composite_beef';

  if (breed.purpose === 'dairy') return 'dairy_blood_fraction';
  if (breed.purpose === 'both') return 'european_dual_purpose';
  return 'continental_british_beef';
}

export function getGradingSystemForBreed(breed: Pick<Breed, 'name' | 'species' | 'purpose'>): BreedGradingSystem {
  return BREED_GRADING_SYSTEMS[resolveGradingSystemKey(breed)];
}

/**
 * High-resolution field photographs for 9 flagship breeds (zero misleading mismatches) +
 * authentic coat/pattern/silhouette visual profiles for all 26 registered breeds so every
 * single breed displays an unmistakable visual identification card.
 */
export function getBreedVisualProfile(breed: Pick<Breed, 'name' | 'species' | 'purpose'>): BreedVisualProfile {
  const n = breed.name.toLowerCase();

  if (n.includes('friesian')) {
    return {
      photoUrl: '/assets/learn/friesian.jpg',
      photoAlt: 'Black-and-white Holstein-Friesian dairy cow',
      coatPrimary: '#1E242B',
      coatSecondary: '#F8FAFC',
      accentColor: '#0C4A6E',
      pattern: 'spotted',
      silhouette: 'dairy_cow',
      origin: 'Netherlands · Bos taurus',
      keyMarkings: 'Sharp black-and-white pied patches, angular dairy wedge frame.',
    };
  }
  if (n.includes('jersey')) {
    return {
      photoUrl: '/assets/learn/jersey_cow.jpg',
      photoAlt: 'Fawn Jersey dairy cow on green pasture',
      coatPrimary: '#B88454',
      coatSecondary: '#4A3728',
      accentColor: '#7C4D1E',
      pattern: 'gradient',
      silhouette: 'dairy_cow',
      origin: 'Channel Islands · Bos taurus',
      keyMarkings: 'Compact fawn coat, dark muzzle with light ring, dished forehead.',
    };
  }
  if (n.includes('ayrshire')) {
    return {
      photoUrl: '/assets/learn/ayrshire.jpg',
      photoAlt: 'Red-and-white Ayrshire dairy cow on Kenyan highland pasture near Mount Kenya',
      coatPrimary: '#8C3B2A',
      coatSecondary: '#F7F4EE',
      accentColor: '#7A2E1F',
      pattern: 'spotted',
      silhouette: 'dairy_cow',
      origin: 'Scotland · Bos taurus',
      keyMarkings: 'Crisp mahogany red-and-white markings, hardy highland legs & udder.',
    };
  }
  if (n.includes('guernsey')) {
    return {
      photoUrl: '/assets/learn/guernsey.jpg',
      photoAlt: 'Purebred golden fawn-and-white Guernsey dairy cow on highland pasture',
      coatPrimary: '#C98A42',
      coatSecondary: '#FBF7F0',
      accentColor: '#8B5A20',
      pattern: 'spotted',
      silhouette: 'dairy_cow',
      origin: 'Channel Islands · Bos taurus',
      keyMarkings: 'Golden fawn-and-white coat, buff nose, golden-tinted butterfat milk.',
    };
  }
  if (n.includes('gyrolando')) {
    return {
      photoUrl: '/assets/learn/gyrolando.jpg',
      photoAlt: 'Gyrolando tropical dairy composite cow with slight hump and mottled coat',
      coatPrimary: '#3B2F2F',
      coatSecondary: '#E7DDD0',
      accentColor: '#1E4E5F',
      pattern: 'spotted',
      silhouette: 'zebu_cow',
      origin: 'Brazil (Gir × Holstein)',
      keyMarkings: 'Dark/white mottled tropical coat, gentle drooping ears, moderate hump.',
    };
  }
  if (n.includes('boran')) {
    return {
      photoUrl: '/assets/learn/boran.jpg',
      photoAlt: 'Improved Kenya Boran beef animal on savanna ranch',
      coatPrimary: '#E3D9C8',
      coatSecondary: '#A8967B',
      accentColor: '#7B3F1D',
      pattern: 'gradient',
      silhouette: 'zebu_cow',
      origin: 'Kenya / East Africa · Bos indicus',
      keyMarkings: 'White, grey, fawn or red coat; pigmented dark skin; distinct hump.',
    };
  }
  if (n.includes('sahiwal')) {
    return {
      photoUrl: '/assets/learn/sahiwal.jpg',
      photoAlt: 'Purebred Kenyan Sahiwal dual-purpose Zebu cow on Naivasha pasture',
      coatPrimary: '#7B3322',
      coatSecondary: '#4E1D13',
      accentColor: '#7B2D1E',
      pattern: 'solid',
      silhouette: 'zebu_cow',
      origin: 'Kenya Stud Line · Bos indicus',
      keyMarkings: 'Deep reddish-brown/mahogany coat, drooping ears, prominent dewlap.',
    };
  }
  if (n.includes('simmental')) {
    return {
      photoUrl: '/assets/learn/simmental.jpg',
      photoAlt: 'Golden-red and white Simmental dual-purpose cow on green highland pasture',
      coatPrimary: '#B87643',
      coatSecondary: '#F8F5EE',
      accentColor: '#6E461F',
      pattern: 'white_face',
      silhouette: 'dual_cow',
      origin: 'Switzerland · Bos taurus',
      keyMarkings: 'Golden-red body with white face, white legs, and heavy balanced frame.',
    };
  }
  if (n.includes('fleckvieh')) {
    return {
      photoUrl: '/assets/learn/fleckvieh.jpg',
      photoAlt: 'Red-gold and white Fleckvieh milking Simmental cow on Kenyan highland pasture',
      coatPrimary: '#A45E32',
      coatSecondary: '#FAF6F0',
      accentColor: '#5B3A1E',
      pattern: 'white_face',
      silhouette: 'dual_cow',
      origin: 'Europe (Milking Simmental)',
      keyMarkings: 'Rich red-gold spotted coat, broad white head, muscular dual udder & rump.',
    };
  }
  if (n.includes('brown swiss')) {
    return {
      photoUrl: '/assets/learn/brown_swiss.jpg',
      photoAlt: 'Purebred Brown Swiss alpine dual-purpose cow with dark muzzle and pale ring',
      coatPrimary: '#7D7165',
      coatSecondary: '#3E362E',
      accentColor: '#4B433B',
      pattern: 'gradient',
      silhouette: 'dual_cow',
      origin: 'Switzerland · Bos taurus',
      keyMarkings: 'Uniform grey-brown alpine coat, dark muzzle ring, pale ear fringe.',
    };
  }
  if (n.includes('montbeliarde')) {
    return {
      photoUrl: '/assets/learn/montbeliarde.jpg',
      photoAlt: 'Purebred Montbeliarde Pie Rouge dual-purpose cow with cherry-red and white coat',
      coatPrimary: '#9E3828',
      coatSecondary: '#FAF7F2',
      accentColor: '#7A2519',
      pattern: 'white_face',
      silhouette: 'dual_cow',
      origin: 'France (Pie Rouge)',
      keyMarkings: 'Deep red patches on bright white body, clean white head, cheese-milk line.',
    };
  }
  if (n.includes('red poll')) {
    return {
      photoUrl: '/assets/learn/red_poll.jpg',
      photoAlt: 'Purebred naturally polled mahogany-red Red Poll dual-purpose cow with white tail switch',
      coatPrimary: '#8E2F23',
      coatSecondary: '#6F2118',
      accentColor: '#6F2118',
      pattern: 'solid',
      silhouette: 'dual_cow',
      origin: 'England · Bos taurus',
      keyMarkings: 'Solid cherry-red coat, naturally polled (no horns), white tail switch.',
    };
  }
  if (n.includes('ankole')) {
    return {
      photoUrl: '/assets/learn/ankole.jpg',
      photoAlt: 'East African Ankole Sanga longhorn cow on golden-green savanna pasture',
      coatPrimary: '#6D2C20',
      coatSecondary: '#E7DDD0',
      accentColor: '#5C2217',
      pattern: 'gradient',
      silhouette: 'longhorn',
      origin: 'East Africa · Heritage Sanga',
      keyMarkings: 'Sweeping lyre-shaped long horns, deep mahogany or pied pastoral coat.',
    };
  }
  if (n.includes('magic')) {
    return {
      photoUrl: '/assets/learn/magic.jpg',
      photoAlt: 'Kenyan MAGIC 50 tropical dual-purpose composite cow on savanna pasture',
      coatPrimary: '#9A5B36',
      coatSecondary: '#E4C39D',
      accentColor: '#683B1F',
      pattern: 'gradient',
      silhouette: 'zebu_cow',
      origin: 'Kenya (KSB / KAGRC Composite)',
      keyMarkings: 'Red/fawn tropical composite coat, sleek short hair, coastal heat resilience.',
    };
  }
  if (n.includes('angus') && !n.includes('brangus')) {
    return {
      photoUrl: '/assets/learn/angus.jpg',
      photoAlt: 'Glossy polled Black Aberdeen Angus beef bull on ranch grassland',
      coatPrimary: '#1D1F22',
      coatSecondary: '#383C42',
      accentColor: '#1E293B',
      pattern: 'solid',
      silhouette: 'beef_bull',
      origin: 'Scotland · Bos taurus',
      keyMarkings: 'Solid glossy black (or red) coat, naturally polled, thick beef topline.',
    };
  }
  if (n.includes('charolais')) {
    return {
      photoUrl: '/assets/learn/charolais.jpg',
      photoAlt: 'Creamy-white Charolais continental beef bull on green ranch pasture',
      coatPrimary: '#EAE4D8',
      coatSecondary: '#C8BFA9',
      accentColor: '#5D5647',
      pattern: 'solid',
      silhouette: 'beef_bull',
      origin: 'France · Bos taurus',
      keyMarkings: 'Creamy white uniform coat, pink muzzle, massive continental muscle frame.',
    };
  }
  if (n.includes('hereford')) {
    return {
      photoUrl: '/assets/learn/hereford.jpg',
      photoAlt: 'Purebred Hereford beef cow with bright white face on deep red body',
      coatPrimary: '#8F3322',
      coatSecondary: '#FAF8F5',
      accentColor: '#752518',
      pattern: 'white_face',
      silhouette: 'beef_bull',
      origin: 'England · Bos taurus',
      keyMarkings: 'Signature pure white face, crest, chest & belly on deep red body.',
    };
  }
  if (n.includes('limousine')) {
    return {
      photoUrl: '/assets/learn/limousine.jpg',
      photoAlt: 'Golden-red Limousine continental beef bull on rolling green ranch pasture',
      coatPrimary: '#C07234',
      coatSecondary: '#904F20',
      accentColor: '#7C3E12',
      pattern: 'gradient',
      silhouette: 'beef_bull',
      origin: 'France · Bos taurus',
      keyMarkings: 'Golden-wheat to reddish-orange coat, light belly & around eyes, heavy lean muscle.',
    };
  }
  if (n.includes('brahman')) {
    return {
      photoUrl: '/assets/learn/brahman.jpg',
      photoAlt: 'Silver-grey Brahman Zebu beef bull with shoulder hump and drooping ears',
      coatPrimary: '#A5A8AD',
      coatSecondary: '#5F6368',
      accentColor: '#3D444D',
      pattern: 'gradient',
      silhouette: 'zebu_cow',
      origin: 'Tropical Zebu · Bos indicus',
      keyMarkings: 'Silver-grey coat with darker shoulders, tall hump, long pendulous ears.',
    };
  }
  if (n.includes('santa gertrudis')) {
    return {
      photoUrl: '/assets/learn/santa_gertrudis.jpg',
      photoAlt: 'Deep cherry-red Santa Gertrudis composite beef bull on sunlit savanna ranch',
      coatPrimary: '#7D281D',
      coatSecondary: '#5A1B12',
      accentColor: '#5F1B12',
      pattern: 'solid',
      silhouette: 'zebu_cow',
      origin: 'Composite (3/8 Brahman · 5/8 Shorthorn)',
      keyMarkings: 'Solid deep cherry-red coat, loose hide & dewlap, tropical beef build.',
    };
  }
  if (n.includes('piemontese')) {
    return {
      photoUrl: '/assets/learn/piemontese.jpg',
      photoAlt: 'Pale silver-grey double-muscled Italian Piemontese beef bull with dark muzzle rings',
      coatPrimary: '#DFDBD3',
      coatSecondary: '#585A5E',
      accentColor: '#42464D',
      pattern: 'gradient',
      silhouette: 'beef_bull',
      origin: 'Italy · Bos taurus',
      keyMarkings: 'Light grey-white coat with dark muzzle/eye rings & sculpted double-muscling.',
    };
  }
  if (n.includes('brangus')) {
    return {
      photoUrl: '/assets/learn/brangus.jpg',
      photoAlt: 'Glossy black polled Brangus composite beef bull with slight Zebu crest',
      coatPrimary: '#1E2023',
      coatSecondary: '#3E4248',
      accentColor: '#252A30',
      pattern: 'solid',
      silhouette: 'zebu_cow',
      origin: 'Composite (3/8 Brahman · 5/8 Angus)',
      keyMarkings: 'Solid black, naturally polled, slight Zebu crest/hump & sleek heat coat.',
    };
  }
  if (breed.species === 'goat' || n.includes('goat')) {
    return {
      photoUrl: '/assets/learn/goats.jpg',
      photoAlt: 'Healthy white Saanen dairy goat on Kenyan farm paddock',
      coatPrimary: '#EFECE6',
      coatSecondary: '#B5ADA1',
      accentColor: '#2D6A4F',
      pattern: 'solid',
      silhouette: 'goat',
      origin: 'Kenya · DGAK / KSB Lines',
      keyMarkings: 'Dairy (Saanen, Toggenburg, Alpine, Anglo-Nubian) & Meat (Boer, Galla, SEA).',
    };
  }
  if (breed.species === 'sheep' || n.includes('sheep')) {
    return {
      photoUrl: '/assets/learn/sheep.jpg',
      photoAlt: 'Purebred Dorper sheep with white body and black head on Kenyan pasture',
      coatPrimary: '#F2EFEA',
      coatSecondary: '#1E1F22',
      accentColor: '#44403C',
      pattern: 'black_head',
      silhouette: 'sheep',
      origin: 'Kenya · KSB Flock Register',
      keyMarkings: 'Hair meat (Dorper, Red Maasai), wool (Merino, Corriedale) & dual lines.',
    };
  }
  if (breed.species === 'pig' || n.includes('pig')) {
    return {
      photoUrl: '/assets/learn/pigs.jpg',
      photoAlt: 'Healthy purebred Large White commercial pig in sunlit farm pen',
      coatPrimary: '#E5B9AC',
      coatSecondary: '#C87D6B',
      accentColor: '#9A4A3A',
      pattern: 'pig',
      silhouette: 'pig',
      origin: 'Kenya · KSB Swine Herd Book',
      keyMarkings: 'Large White, Landrace, Duroc (red), Hampshire (belted), Large Black.',
    };
  }
  return {
    photoUrl: '/assets/learn/chickens.jpg',
    photoAlt: 'Improved Kenyan Kienyeji and Kuroiler dual-purpose rooster and hen',
    coatPrimary: '#B8662E',
    coatSecondary: '#2F2722',
    accentColor: '#8B4A1E',
    pattern: 'poultry',
    silhouette: 'chicken',
    origin: 'Kenya · KALRO / Poultry Registry',
    keyMarkings: 'Indigenous Kienyeji, improved KC1–KC3, Kuroiler, Rainbow Rooster, layers & broilers.',
  };
}

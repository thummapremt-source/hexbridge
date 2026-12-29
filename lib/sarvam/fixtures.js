// Deterministic mock fixtures for Sarvam Phase 0. No network, no AI.
// The phone number in these samples (98765 43210) is fictitious and is
// there to prove masking. The spoken budget is there to prove that a
// budget is never turned into a field or used for the tier.

const BRIEF = {
  'en-IN':
    'Hello, this is a 2 BHK flat in Kondapur, Hyderabad. I need a modular kitchen of 10 ft × 8 ft, wardrobes in both bedrooms, each 7 ft wide and 9 ft high, and a TV unit in the 16 ft × 11 ft living room. I want a premium finish. We want the work completed in about 60 days. The budget is around ₹6,50,000. You can call me on 98765 43210.',
  'hi-IN':
    'नमस्ते, यह कोंडापुर, हैदराबाद में एक 2 BHK फ्लैट है। मुझे 10 ft × 8 ft का मॉड्यूलर किचन चाहिए, दोनों बेडरूम में वार्डरोब, हर एक 7 ft चौड़ा और 9 ft ऊँचा, और 16 ft × 11 ft के लिविंग रूम में एक TV यूनिट। मुझे प्रीमियम फिनिश चाहिए। हम चाहते हैं कि काम लगभग 60 दिनों में पूरा हो। बजट लगभग ₹6,50,000 है। आप मुझे 98765 43210 पर कॉल कर सकते हैं।',
  'te-IN':
    'నమస్కారం, ఇది కొండాపూర్, హైదరాబాద్‌లో ఒక 2 BHK ఫ్లాట్. నాకు 10 ft × 8 ft మాడ్యులర్ కిచెన్ కావాలి, రెండు బెడ్‌రూమ్‌లలో వార్డ్‌రోబ్‌లు, ఒక్కొక్కటి 7 ft వెడల్పు, 9 ft ఎత్తు, మరియు 16 ft × 11 ft లివింగ్ రూమ్‌లో ఒక TV యూనిట్ కావాలి. నాకు ప్రీమియం ఫినిష్ కావాలి. పని సుమారు 60 రోజుల్లో పూర్తి కావాలి. బడ్జెట్ సుమారు ₹6,50,000. మీరు నన్ను 98765 43210 కి కాల్ చేయవచ్చు.',
  mixed:
    'Hello, maadi 2 BHK flat, Kondapur, Hyderabad lo undi. Kitchen 10 ft × 8 ft modular ga cheyyali, rendu bedrooms lo wardrobes, okkokati 7 ft wide, 9 ft height. Living room 16 ft × 11 ft lo oka TV unit kavali. Premium finish kavali. Work 60 days lo complete avvali. Budget around ₹6,50,000. Naaku 98765 43210 ki call cheyyandi.',
}

// Suggestions the homeowner must confirm one by one. Deliberately no
// budget and no tier: tier is always worked out from scope + finish.
const BRIEF_SUGGESTIONS = {
  home_size: '2bhk',
  rooms: 'Modular kitchen 10 ft × 8 ft; wardrobes in 2 bedrooms, each 7 ft wide × 9 ft high; TV unit in the 16 ft × 11 ft living room',
  scope_type: 'full_home',
  finish_level: 'premium',
  state: 'Telangana',
  city_area: 'Hyderabad (Kondapur)',
  timeline_days: 60,
}

export const VOICE_FIXTURES = Object.freeze(
  Object.fromEntries(
    Object.entries(BRIEF).map(([code, original]) => [
      code,
      Object.freeze({ languageCode: code, original, english: BRIEF['en-IN'], suggestions: { ...BRIEF_SUGGESTIONS } }),
    ]),
  ),
)

// Translation fixtures. Every translation keeps the same digits, units,
// ₹ amounts and names (in that language's script).
export const TRANSLATION_FIXTURES = Object.freeze([
  {
    id: 'brief-2bhk',
    texts: { 'en-IN': BRIEF['en-IN'], 'hi-IN': BRIEF['hi-IN'], 'te-IN': BRIEF['te-IN'] },
    preserve: ['2 BHK', '10 ft', '8 ft', '7 ft', '9 ft', '16 ft', '11 ft', '60', '₹6,50,000'],
    names: {
      'en-IN': ['Kondapur', 'Hyderabad'],
      'hi-IN': ['कोंडापुर', 'हैदराबाद'],
      'te-IN': ['కొండాపూర్', 'హైదరాబాద్'],
    },
  },
  {
    id: 'message-site-visit',
    texts: {
      'en-IN': 'Can we visit the site on Saturday at 11 am? I will bring the kitchen layout for the 10 ft × 8 ft space and a quote of ₹1,85,000 for the modular kitchen.',
      'hi-IN': 'क्या हम शनिवार को सुबह 11 बजे साइट पर आ सकते हैं? मैं 10 ft × 8 ft जगह के लिए किचन लेआउट और मॉड्यूलर किचन के लिए ₹1,85,000 का कोटेशन लेकर आऊँगा।',
      'te-IN': 'శనివారం ఉదయం 11 గంటలకు సైట్‌కి రావచ్చా? 10 ft × 8 ft స్థలానికి కిచెన్ లేఅవుట్, మాడ్యులర్ కిచెన్‌కి ₹1,85,000 కొటేషన్ తీసుకువస్తాను.',
    },
    preserve: ['11', '10 ft', '8 ft', '₹1,85,000'],
    names: { 'en-IN': [], 'hi-IN': [], 'te-IN': [] },
  },
  {
    id: 'message-wardrobe',
    texts: {
      'en-IN': 'Please share the laminate options for the wardrobe. The bedroom wall is 10 ft 6 in wide and the loft is 2 ft deep.',
      'hi-IN': 'कृपया वार्डरोब के लिए लैमिनेट के विकल्प भेजें। बेडरूम की दीवार 10 ft 6 in चौड़ी है और लॉफ्ट 2 ft गहरा है।',
      'te-IN': 'దయచేసి వార్డ్‌రోబ్ కోసం లామినేట్ ఆప్షన్లు పంపండి. బెడ్‌రూమ్ గోడ 10 ft 6 in వెడల్పు, లాఫ్ట్ 2 ft లోతు ఉంది.',
    },
    preserve: ['10 ft 6 in', '2 ft'],
    names: { 'en-IN': [], 'hi-IN': [], 'te-IN': [] },
  },
])

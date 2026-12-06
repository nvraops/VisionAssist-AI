import type { DistanceBucket, HorizontalPosition, SpatialDetection } from './spatial';

export type SpeechLanguage = 'en' | 'hi' | 'ta';

export function getSpeechBcp47(lang: SpeechLanguage): string {
  switch (lang) {
    case 'hi':
      return 'hi-IN';
    case 'ta':
      return 'ta-IN';
    default:
      return 'en-US';
  }
}

const COCO_HINDI_LABELS: Record<string, string> = {
  person: 'व्यक्ति',
  bicycle: 'साइकिल',
  car: 'कार',
  motorcycle: 'मोटरसाइकिल',
  airplane: 'हवाई जहाज़',
  bus: 'बस',
  train: 'ट्रेन',
  truck: 'ट्रक',
  boat: 'नाव',
  'traffic light': 'ट्रैफ़िक लाइट',
  'fire hydrant': 'फ़ायर हाइड्रेंट',
  'stop sign': 'स्टॉप साइन',
  'parking meter': 'पार्किंग मीटर',
  bench: 'बेंच',
  bird: 'पक्षी',
  cat: 'बिल्ली',
  dog: 'कुत्ता',
  horse: 'घोड़ा',
  sheep: 'भेड़',
  cow: 'गाय',
  elephant: 'हाथी',
  bear: 'भालू',
  zebra: 'ज़ेबरा',
  giraffe: 'जिराफ़',
  backpack: 'बैग',
  umbrella: 'छाता',
  handbag: 'हैंडबैग',
  tie: 'टाई',
  suitcase: 'सूटकेस',
  frisbee: 'फ़्रिसबी',
  skis: 'स्की',
  snowboard: 'स्नोबोर्ड',
  'sports ball': 'गेंद',
  kite: 'पतंग',
  'baseball bat': 'बल्ला',
  'baseball glove': 'दस्ताना',
  skateboard: 'स्केटबोर्ड',
  surfboard: 'सर्फ़बोर्ड',
  'tennis racket': 'टेनिस रैकेट',
  bottle: 'बोतल',
  'wine glass': 'गिलास',
  cup: 'कप',
  fork: 'काँटा',
  knife: 'चाकू',
  spoon: 'चम्मच',
  bowl: 'कटोरी',
  banana: 'केला',
  apple: 'सेब',
  sandwich: 'सैंडविच',
  orange: 'संतरा',
  broccoli: 'ब्रोकली',
  carrot: 'गाजर',
  'hot dog': 'हॉट डॉग',
  pizza: 'पिज़्ज़ा',
  donut: 'डोनट',
  cake: 'केक',
  chair: 'कुर्सी',
  couch: 'सोफ़ा',
  'potted plant': 'गमले का पौधा',
  bed: 'बिस्तर',
  'dining table': 'मेज़',
  toilet: 'शौचालय',
  tv: 'टीवी',
  laptop: 'लैपटॉप',
  mouse: 'माउस',
  remote: 'रिमोट',
  keyboard: 'कीबोर्ड',
  'cell phone': 'फ़ोन',
  microwave: 'माइक्रोवेव',
  oven: 'ओवन',
  toaster: 'टोस्टर',
  sink: 'सिंक',
  refrigerator: 'फ़्रिज',
  book: 'किताब',
  clock: 'घड़ी',
  vase: 'फूलदान',
  scissors: 'कैंची',
  'teddy bear': 'टेडी बियर',
  'hair drier': 'हेयर ड्रायर',
  toothbrush: 'टूथब्रश',
};

const COCO_TAMIL_LABELS: Record<string, string> = {
  person: 'நபர்',
  bicycle: 'மிதிவண்டி',
  car: 'கார்',
  motorcycle: 'இருசக்கர வாகனம்',
  airplane: 'விமானம்',
  bus: 'பேருந்து',
  train: 'ரயில்',
  truck: 'சரக்கு வாகனம்',
  boat: 'படகு',
  'traffic light': 'போக்குவரத்து விளக்கு',
  'fire hydrant': 'தீயணைப்பு குழாய்',
  'stop sign': 'நிறுத்த பலகை',
  'parking meter': 'நிறுத்த மீட்டர்',
  bench: 'பெஞ்ச்',
  bird: 'பறவை',
  cat: 'பூனை',
  dog: 'நாய்',
  horse: 'குதிரை',
  sheep: 'ஆடு',
  cow: 'மாடு',
  elephant: 'யானை',
  bear: 'கரடி',
  zebra: 'வரிக்குதிரை',
  giraffe: 'ஒட்டகச்சிவிங்கி',
  backpack: 'முதுகுப்பை',
  umbrella: 'குடை',
  handbag: 'கைப்பை',
  tie: 'டை',
  suitcase: 'சூட்கேஸ்',
  frisbee: 'வட்டு',
  skis: 'பனிச்சறுக்கு',
  snowboard: 'பனிப்பலகை',
  'sports ball': 'பந்து',
  kite: 'பட்டம்',
  'baseball bat': 'மட்டை',
  'baseball glove': 'கையுறை',
  skateboard: 'சறுக்குப்பலகை',
  surfboard: 'அலைச்சறுக்கு பலகை',
  'tennis racket': 'டென்னிஸ் மட்டை',
  bottle: 'பாட்டில்',
  'wine glass': 'கண்ணாடி குவளை',
  cup: 'கோப்பை',
  fork: 'முட்கரண்டி',
  knife: 'கத்தி',
  spoon: 'கரண்டி',
  bowl: 'கிண்ணம்',
  banana: 'வாழைப்பழம்',
  apple: 'ஆப்பிள்',
  sandwich: 'சாண்ட்விச்',
  orange: 'ஆரஞ்சு',
  broccoli: 'ப்ரோக்கோலி',
  carrot: 'கேரட்',
  'hot dog': 'ஹாட் டாக்',
  pizza: 'பீட்சா',
  donut: 'டோனட்',
  cake: 'கேக்',
  chair: 'நாற்காலி',
  couch: 'சோபா',
  'potted plant': 'தொட்டி செடி',
  bed: 'படுக்கை',
  'dining table': 'உணவு மேசை',
  toilet: 'கழிப்பறை',
  tv: 'தொலைக்காட்சி',
  laptop: 'மடிக்கணினி',
  mouse: 'மவுஸ்',
  remote: 'ரிமோட்',
  keyboard: 'விசைப்பலகை',
  'cell phone': 'கைபேசி',
  microwave: 'மைக்ரோவேவ்',
  oven: 'அடுப்பு',
  toaster: 'டோஸ்டர்',
  sink: 'கழுவு தொட்டி',
  refrigerator: 'குளிர்சாதன பெட்டி',
  book: 'புத்தகம்',
  clock: 'கடிகாரம்',
  vase: 'பூச்சாடி',
  scissors: 'கத்திரிக்கோல்',
  'teddy bear': 'டெடி பொம்மை',
  'hair drier': 'முடி உலர்த்தி',
  toothbrush: 'பல் துலக்கி',
};

const POSITION_HINDI: Record<HorizontalPosition, string> = {
  left: 'बाएँ',
  center: 'सामने बीच में',
  right: 'दाएँ',
};

const POSITION_TAMIL: Record<HorizontalPosition, string> = {
  left: 'இடது',
  center: 'நேர் நடுவில்',
  right: 'வலது',
};

const DISTANCE_HINDI: Record<DistanceBucket, string> = {
  near: 'पास',
  far: 'दूर',
};

const DISTANCE_TAMIL: Record<DistanceBucket, string> = {
  near: 'அருகில்',
  far: 'தொலைவில்',
};

function capitalize(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function translateLabel(label: string, lang: SpeechLanguage): string {
  if (lang === 'hi') {
    return COCO_HINDI_LABELS[label.toLowerCase()] ?? label;
  }
  if (lang === 'ta') {
    return COCO_TAMIL_LABELS[label.toLowerCase()] ?? label;
  }
  return capitalize(label);
}

export function formatSpatialAnnouncement(
  detection: SpatialDetection,
  lang: SpeechLanguage = 'en',
): string {
  if (lang === 'hi') {
    return `${translateLabel(detection.label, 'hi')}, ${POSITION_HINDI[detection.position]}, ${DISTANCE_HINDI[detection.distance]}`;
  }
  if (lang === 'ta') {
    return `${translateLabel(detection.label, 'ta')}, ${POSITION_TAMIL[detection.position]}, ${DISTANCE_TAMIL[detection.distance]}`;
  }
  return `${translateLabel(detection.label, 'en')}, ${detection.position}, ${detection.distance}`;
}

export function getObstacleAlertPhrase(lang: SpeechLanguage): string {
  if (lang === 'hi') {
    return 'सामने बहुत पास कोई वस्तु है';
  }
  if (lang === 'ta') {
    return 'முன்னால் மிக அருகில் ஒரு பொருள் உள்ளது';
  }
  return 'Object very close ahead';
}

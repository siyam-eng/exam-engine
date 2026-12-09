import type { Exam } from '../domain/types';

export const TEST_DU_EXAM: Exam = {
  examTitle: 'DU B-Unit Practice Test Fixture',
  durationMinutes: 10,
  negativeMark: 0.25,
  passages: [
    {
      id: 'p1',
      title: 'Reading Passage (Questions 3–4)',
      text: 'Public libraries have long served as quiet equalizers in urban life. Long before digital archives existed, they offered anyone—regardless of background or income—the freedom to read, question, and learn without charge.\nToday, even as search engines make facts instant, libraries remain vital civic spaces where deep reading and community dialogue still flourish.',
    },
  ],
  questions: [
    {
      id: 1,
      subject: 'Bangla',
      passage: 'মোদের গরব, মোদের আশা, আ-মরি বাংলা ভাষা!',
      question: 'উদ্দীপকের চরণটির রচয়িতা কে?',
      options: [
        'অতুলপ্রসাদ সেন',
        'রবীন্দ্রনাথ ঠাকুর',
        'কাজী নজরুল ইসলাম',
        'দ্বিজেন্দ্রলাল রায়',
      ],
      correctIndex: 0,
      explanation:
        'বিখ্যাত দেশাত্মবোধক গান “মোদের গরব, মোদের আশা, আ-মরি বাংলা ভাষা”-এর রচয়িতা অতুলপ্রসাদ সেন।',
    },
    {
      id: 2,
      subject: 'Bangla',
      question: '“__অর্ধচন্দ্র__” বাগধারাটির সঠিক অর্থ কোনটি?',
      options: [
        'গলাধাক্কা দেওয়া',
        'অর্ধেক চাঁদ',
        'অসমাপ্ত কাজ',
        'অলৌকিক ঘটনা',
      ],
      correctIndex: 0,
      explanation:
        '“অর্ধচন্দ্র” বাগধারাটির প্রচলিত অর্থ হলো গলাধাক্কা দেওয়া বা তাড়িয়ে দেওয়া।',
    },
    {
      id: 3,
      subject: 'English',
      passageId: 'p1',
      question:
        'According to the passage, what role have public libraries historically played in cities?',
      options: [
        'They functioned as exclusive clubs for academics.',
        'They provided free and equal access to knowledge.',
        'They replaced search engines for instant fact-checking.',
        'They charged modest fees for community dialogue.',
      ],
      correctIndex: 1,
      explanation:
        'The first paragraph describes libraries as “quiet equalizers” that offered anyone the freedom to read and learn without charge.',
    },
    {
      id: 4,
      subject: 'English',
      passageId: 'p1',
      question:
        'In the second paragraph, the word __vital__ is closest in meaning to—',
      options: ['outdated', 'essential', 'temporary', 'optional'],
      correctIndex: 1,
      explanation:
        '“Vital” means essential or indispensable, matching the author’s point that libraries remain important civic spaces.',
    },
    {
      id: 5,
      subject: 'English',
      question:
        'Choose the correct synonym for the underlined word: The committee praised her __lucid__ explanation of the constitutional amendment.',
      options: ['ambiguous', 'clear', 'hesitant', 'lengthy'],
      correctIndex: 1,
      explanation:
        '“Lucid” means expressed clearly and easy to understand; “ambiguous” is an antonym.',
    },
    {
      id: 6,
      subject: 'English',
      question:
        'Neither the professor nor his graduate assistants _____ able to attend the symposium yesterday.',
      options: ['was', 'were', 'is', 'has been'],
      correctIndex: 1,
      explanation:
        'With “neither ... nor”, the verb agrees with the nearer subject (“his graduate assistants”, plural), and “yesterday” requires the past tense “were”.',
    },
    {
      id: 7,
      subject: 'General Knowledge',
      question: 'ঢাকা বিশ্ববিদ্যালয় কবে প্রতিষ্ঠিত হয়?',
      options: [
        '১ জুলাই ১৯২১',
        '২১ ফেব্রুয়ারি ১৯৫২',
        '১৬ ডিসেম্বর ১৯৭১',
        '১ জুলাই ১৯১১',
      ],
      correctIndex: 0,
      explanation:
        '১৯২১ সালের ১ জুলাই আনুষ্ঠানিকভাবে ঢাকা বিশ্ববিদ্যালয়ের শিক্ষা কার্যক্রম শুরু হয়।',
    },
    {
      id: 8,
      subject: 'General Knowledge',
      question: 'জাতিসংঘের সদর দপ্তর কোথায় অবস্থিত?',
      options: ['জেনেভা', 'নিউইয়র্ক', 'প্যারিস', 'ভিয়েনা'],
      correctIndex: 1,
      explanation:
        'জাতিসংঘের (United Nations) সদর দপ্তর যুক্তরাষ্ট্রের নিউইয়র্ক শহরে অবস্থিত।',
    },
  ],
};

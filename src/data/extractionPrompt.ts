export const EXTRACTION_PROMPT = `You are converting a Dhaka University (DU) B-Unit admission coaching MCQ PDF into a strictly valid Exam JSON file for Exam Engine.

OUTPUT FORMAT
Return ONLY a single valid JSON object (no commentary before or after). Follow this exact schema:

{
  "examTitle": "Focus English Paper Final 01",
  "durationMinutes": 45,
  "negativeMark": 0.25,
  "passages": [
    {
      "id": "p1",
      "title": "Reading Passage (Questions 1–5)",
      "text": "Full reading passage text.\\nUse \\\\n for paragraph or stanza breaks."
    }
  ],
  "questions": [
    {
      "id": 1,
      "subject": "English",
      "passageId": "p1",
      "question": "Choose the closest meaning of the __underlined__ word.",
      "options": ["Option one", "Option two", "Option three", "Option four"],
      "correctIndex": 0,
      "explanation": "Brief rationale explaining why option one is correct."
    },
    {
      "id": 2,
      "subject": "Bangla",
      "passage": "উদ্দীপকের কবিতার চরণ (শুধু একটি প্রশ্নের জন্য হলে inline passage ব্যবহার করুন)",
      "question": "চরণটির রচয়িতা কে?",
      "options": ["প্রথম বিকল্প", "দ্বিতীয় বিকল্প", "তৃতীয় বিকল্প", "চতুর্থ বিকল্প"],
      "correctIndex": 0,
      "explanation": "সঠিক উত্তরের সংক্ষিপ্ত ব্যাখ্যা।"
    }
  ]
}

STRICT RULES
1. MCQ ONLY: Extract every multiple-choice question in order with unique sequential integer "id" values (1, 2, 3, ...). Stop before any Written / রচনামূলক section.
2. CANONICAL SUBJECTS: Set "subject" on every question to one of "Bangla", "English", or "General Knowledge" (or the exact subject name printed on the paper).
3. PASSAGES:
   - If 2 or more questions share a reading passage or Bangla poem/উদ্দীপক, put it once in the top-level "passages" array with a unique "id" (e.g. "p1", "p2") and reference it via "passageId" on those questions.
   - If only 1 question has a short standalone quote or stanza, put it directly in that question's "passage" string field.
   - Omit "passages", "passageId", and "passage" when not needed.
4. INLINE MARKUP (NO RAW HTML):
   - Use __underline__ for underlined words or phrases (critical for DU B-Unit grammar/vocabulary questions).
   - Use **bold** for bold and *italic* for italic.
   - Use \\n for line or paragraph breaks.
   - NEVER output raw HTML tags such as <u>, <b>, <i>, or <br>.
5. BANGLA UNICODE (UTF-8) ONLY:
   - Transcribe all Bangla text in clean, natural Bangla Unicode (UTF-8).
   - NEVER copy garbled legacy Bijoy ANSI / SutonnyMJ ASCII text (e.g. "evsjv", "†", "‡", "Ö", "¶"). Read the PDF pages visually if needed.
6. OPTIONS & PREFIX STRIPPING:
   - Each question must have 2 to 5 non-empty option strings.
   - Strip all leading option prefixes such as "a) ", "b. ", "(A) ", "ক) ", "খ. " from option strings.
7. 0-BASED ANSWER KEY & VERIFICATION:
   - "correctIndex" MUST be a 0-based integer: a/A/ক = 0, b/B/খ = 1, c/C/গ = 2, d/D/ঘ = 3, e/E/ঙ = 4.
   - Double-check EVERY single question's "correctIndex" against the PDF's official answer key and verify 0 <= correctIndex < options.length.
8. EXPLANATIONS:
   - Include "explanation" when the PDF provides one; strip leading labels like "Explanation:" or "ব্যাখ্যা:". Omit the field if none exists.
9. FINAL SELF-CHECK:
   - Verify valid JSON syntax, no trailing commas, non-empty examTitle, positive durationMinutes, negativeMark >= 0 (default 0.25 for DU B-Unit), no duplicate question ids, and every passageId exists in passages[].`;

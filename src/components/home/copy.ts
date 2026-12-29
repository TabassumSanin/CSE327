export type HomeLanguage = "en" | "bn";

export const homeCopy = {
  en: {
    hero: {
      headline: "Leftover food from tonight's event can feed someone tonight.",
      body: "Restaurants, kitchens and event hosts can list surplus food here. After an administrator approves it, a registered recipient can reserve and collect it.",
      primary: "Donate Food",
      secondary: "Find Food",
      safety: "An administrator reviews every food before recipients can see it.",
      photoLabel: "Fried rice in catering trays",
      photoCaption:
        "Stock photo, used as an example",
    },
    statsLabel: "Sample data for demonstration",
    statsNote: "Counts below come from the demo data set, not live production figures.",
    stats: {
      open: "Open donations now",
      recipients: "Registered recipients",
      reservations: "Reservations on record",
      collected: "Collected and confirmed",
    },
    how: {
      title: "Four steps, and a record at each one",
      description:
        "The full process, including account approvals and the manual safety review, is on the How it works page.",
      link: "Read the full process",
      steps: [
        {
          title: "Post the food",
          description:
            "Add the food, quantity, storage, allergens, preparation time and pickup window.",
          detail: "You can use a phone or a computer.",
        },
        {
          title: "Check the food",
          description:
            "Fixed rules limit the safe time for each food type. Then an administrator approves or rejects the food.",
          detail: "Recipients cannot see the food before it is approved.",
        },
        {
          title: "Find a recipient",
          description:
            "Recipients browse approved food, or post a demand and see suggestions. Fixed rules score each suggestion by time left, quantity, dietary needs and urgency.",
          detail: "A suggestion never reserves food.",
        },
        {
          title: "Reserve and collect",
          description:
            "The recipient reserves the food, confirms, and gets a pickup code. The donor enters the code when the food is collected.",
          detail: "The donor, recipient, quantity and time are recorded.",
        },
      ],
    },
    benefits: {
      title: "Built for sharing food in Dhaka",
      description: "One place to list, review, reserve and collect surplus food.",
      featureTitle: "Every food is checked before recipients see it",
      featureBody:
        "The form asks for storage, allergens and times, and limits the safe time by food type. An administrator makes the final decision.",
      bullets: [
        "The safe-time limit depends on the type of food. For cooked food, it also depends on storage and temperature.",
        "A listing cannot be sent without allergen information.",
        "Approvals, rejections and pickups are recorded.",
      ],
      safetyTitle: "Community Food Safety",
      safetyText:
        "Rules and admin review are a safety aid, not a guarantee. Always check the food before you eat or serve it.",
      items: [
        {
          title: "Clear pickup details",
          description:
            "The listing shows the pickup time. The recipient sees the address after confirming the reservation.",
        },
        {
          title: "One record per pickup",
          description:
            "Donor, recipient, quantity and time are stored. The admin report reads the same numbers.",
        },
        {
          title: "English and Bangla",
          description:
            "The switch is at the top of the page. Some pages are still only in English.",
        },
      ],
    },
    categories: {
      title: "What moves through the exchange",
      description:
        "Each category takes a different route: hot food needs a fast pickup, packaged food can wait.",
      photoLabel: "Crates of fruit and vegetables outside a shop",
      photoCaption: "Stock photo, used as an example",
      sample: "Sample data for demonstration",
      labels: {
        "Prepared Food": "Prepared food",
        "Packaged Food": "Packaged food",
        Produce: "Produce",
        Bakery: "Bakery",
        Refrigerated: "Refrigerated",
        Frozen: "Frozen",
      } as Record<string, string>,
      descriptions: {
        "Prepared Food": "Hot meals, rice and curry",
        "Packaged Food": "Sealed rice, lentils and milk powder",
        Produce: "Fruit and vegetables from farms",
        Bakery: "Bread, pastries and day-old bakes",
        Refrigerated: "Dairy, yoghurt and chilled meals",
        Frozen: "Meat and parathas at -18°C",
      } as Record<string, string>,
    },
    featured: {
      title: "Sample listings",
      description:
        "Three examples of how food can look on the platform. They are not real donations.",
      note: "Sample listings from the demo data set.",
      cta: "See all available food",
      view: "View details",
      awaiting: "Awaiting review",
      needsAdmin: "Needs admin review",
      available: "Available",
      listed: "Listed",
      collectBy: "Collect by",
      labels: { safe: "Safe", soon: "Use soon", review: "Needs review" },
      risks: {
        "DON-1001": {
          level: "safe" as const,
          reason: "Kept hot, above 60°C. Hot food should be collected quickly.",
        },
        "DON-1011": {
          level: "soon" as const,
          reason: "Ripe fruit. Best collected soon.",
        },
        "DON-1005": {
          level: "review" as const,
          reason: "The cold storage record is not complete. An admin must check it first.",
        },
      } as Record<string, { level: "safe" | "soon" | "review"; reason: string }>,
    },
    cta: {
      headline:
        "Have extra food? List it here, and a registered recipient can collect it.",
      body: "Restaurants, bakeries, farms and event hosts can post surplus food. The listing shows the pickup time before anyone confirms.",
      primary: "List surplus food",
      secondary: "Find food",
      note: "This is a CSE 327 demonstration. Figures on this page are sample data.",
    },
  },
  bn: {
    hero: {
      headline: "আজ রাতের অনুষ্ঠানের বাড়তি খাবার আজ রাতেই কারও পাতে যেতে পারে।",
      body: "রেস্তোরাঁ, রান্নাঘর ও অনুষ্ঠান আয়োজকরা এখানে বাড়তি খাবার তালিকা করতে পারেন। অ্যাডমিন অনুমোদন দিলে নিবন্ধিত গ্রহীতা খাবারটি সংরক্ষণ করে সংগ্রহ করতে পারেন।",
      primary: "খাবার দান করুন",
      secondary: "খাবার খুঁজুন",
      safety: "গ্রহীতারা দেখার আগে একজন অ্যাডমিন প্রতিটি খাবার পর্যালোচনা করেন।",
      photoLabel: "ক্যাটারিং ট্রেতে ফ্রাইড রাইস",
      photoCaption:
        "উদাহরণ হিসেবে ব্যবহৃত স্টক ছবি",
    },
    statsLabel: "প্রদর্শনের জন্য নমুনা তথ্য",
    statsNote: "নিচের সংখ্যাগুলো ডেমো ডেটা সেট থেকে নেওয়া, সরাসরি ব্যবহারের হিসাব নয়।",
    stats: {
      open: "এখন খোলা অনুদান",
      recipients: "নিবন্ধিত গ্রহীতা",
      reservations: "সংরক্ষণের রেকর্ড",
      collected: "সংগৃহীত ও নিশ্চিত",
    },
    how: {
      title: "চারটি ধাপ, প্রতিটিতে একটি রেকর্ড",
      description:
        "অ্যাকাউন্ট অনুমোদন ও ম্যানুয়াল নিরাপত্তা পর্যালোচনাসহ পুরো প্রক্রিয়া 'কীভাবে কাজ করে' পৃষ্ঠায় আছে।",
      link: "পুরো প্রক্রিয়া পড়ুন",
      steps: [
        {
          title: "খাবার তালিকা করুন",
          description:
            "খাবারের নাম, পরিমাণ, সংরক্ষণ, অ্যালার্জেন, তৈরির সময় ও পিকআপের সময় লিখুন।",
          detail: "ফোন বা কম্পিউটার, দুটোতেই করা যায়।",
        },
        {
          title: "খাবার যাচাই",
          description:
            "নির্দিষ্ট নিয়ম অনুযায়ী প্রতিটি ধরনের খাবারের নিরাপদ সময় সীমিত থাকে। এরপর অ্যাডমিন অনুমোদন বা প্রত্যাখ্যান করেন।",
          detail: "অনুমোদনের আগে গ্রহীতারা খাবারটি দেখতে পান না।",
        },
        {
          title: "গ্রহীতা খুঁজে পাওয়া",
          description:
            "গ্রহীতারা অনুমোদিত খাবার দেখেন, অথবা চাহিদা পোস্ট করে পরামর্শ পান। বাকি সময়, পরিমাণ, খাদ্যাভ্যাস ও জরুরি প্রয়োজন দেখে নির্দিষ্ট নিয়মে স্কোর দেওয়া হয়।",
          detail: "পরামর্শ মানেই খাবার সংরক্ষিত নয়।",
        },
        {
          title: "সংরক্ষণ ও সংগ্রহ",
          description:
            "গ্রহীতা খাবার সংরক্ষণ করে নিশ্চিত করেন এবং একটি পিকআপ কোড পান। খাবার নেওয়ার সময় দাতা কোডটি লেখেন।",
          detail: "দাতা, গ্রহীতা, পরিমাণ ও সময়ের রেকর্ড থাকে।",
        },
      ],
    },
    benefits: {
      title: "ঢাকায় খাবার ভাগ করে নেওয়ার জন্য তৈরি",
      description: "বাড়তি খাবার তালিকা, পর্যালোচনা, সংরক্ষণ ও সংগ্রহ, সব এক জায়গায়।",
      featureTitle: "গ্রহীতারা দেখার আগেই প্রতিটি খাবার যাচাই হয়",
      featureBody:
        "ফর্মে সংরক্ষণ, অ্যালার্জেন ও সময় লিখতে হয়, এবং খাবারের ধরন অনুযায়ী নিরাপদ সময় সীমিত থাকে। শেষ সিদ্ধান্ত নেন অ্যাডমিন।",
      bullets: [
        "নিরাপদ সময়ের সীমা খাবারের ধরনের ওপর নির্ভর করে। রান্না করা খাবারের ক্ষেত্রে সংরক্ষণ ও তাপমাত্রাও দেখা হয়।",
        "অ্যালার্জেনের তথ্য ছাড়া তালিকা পাঠানো যায় না।",
        "অনুমোদন, প্রত্যাখ্যান ও পিকআপের রেকর্ড থাকে।",
      ],
      safetyTitle: "কমিউনিটি খাদ্য নিরাপত্তা",
      safetyText:
        "নিয়ম ও অ্যাডমিনের পর্যালোচনা নিরাপত্তায় সাহায্য করে, কিন্তু নিশ্চয়তা দেয় না। খাওয়ার বা পরিবেশনের আগে সবসময় খাবার দেখে নিন।",
      items: [
        {
          title: "পিকআপের স্পষ্ট তথ্য",
          description:
            "তালিকায় পিকআপের সময় দেখা যায়। সংরক্ষণ নিশ্চিত করার পর গ্রহীতা ঠিকানা দেখতে পান।",
        },
        {
          title: "প্রতিটি পিকআপের রেকর্ড",
          description:
            "দাতা, গ্রহীতা, পরিমাণ ও সময় সংরক্ষিত থাকে। অ্যাডমিন প্রতিবেদনে একই সংখ্যা দেখা যায়।",
        },
        {
          title: "ইংরেজি ও বাংলা",
          description:
            "ভাষা বদলানোর বোতাম পৃষ্ঠার উপরে আছে। কিছু পৃষ্ঠা এখনও শুধু ইংরেজিতে।",
        },
      ],
    },
    categories: {
      title: "এক্সচেঞ্জে কী কী আসে",
      description:
        "প্রতিটি বিভাগের পথ আলাদা: গরম খাবারে দ্রুত পিকআপ দরকার, প্যাকেটজাত খাবার অপেক্ষা করতে পারে।",
      photoLabel: "দোকানের সামনে ফল ও সবজির ক্রেট",
      photoCaption: "উদাহরণ হিসেবে ব্যবহৃত স্টক ছবি",
      sample: "প্রদর্শনের জন্য নমুনা তথ্য",
      labels: {
        "Prepared Food": "প্রস্তুত খাবার",
        "Packaged Food": "প্যাকেটজাত খাবার",
        Produce: "তাজা ফল ও সবজি",
        Bakery: "বেকারি",
        Refrigerated: "ফ্রিজে রাখা খাবার",
        Frozen: "হিমায়িত খাবার",
      } as Record<string, string>,
      descriptions: {
        "Prepared Food": "গরম খাবার, ভাত ও তরকারি",
        "Packaged Food": "সিল করা চাল, ডাল ও গুঁড়া দুধ",
        Produce: "খামার থেকে ফল ও সবজি",
        Bakery: "রুটি, পেস্ট্রি ও আগের দিনের বেক",
        Refrigerated: "দুধ, দই ও ঠান্ডা খাবার",
        Frozen: "মাংস ও পরোটা, -১৮°সে-তে",
      } as Record<string, string>,
    },
    featured: {
      title: "নমুনা তালিকা",
      description: "প্ল্যাটফর্মে খাবার কেমন দেখাতে পারে, তার তিনটি উদাহরণ। এগুলো আসল অনুদান নয়।",
      note: "ডেমো ডেটা সেট থেকে নমুনা তালিকা।",
      cta: "সব খাবার দেখুন",
      view: "বিস্তারিত দেখুন",
      awaiting: "পর্যালোচনার অপেক্ষায়",
      needsAdmin: "অ্যাডমিন পর্যালোচনা প্রয়োজন",
      available: "উপলব্ধ",
      listed: "তালিকাভুক্ত",
      collectBy: "সংগ্রহের শেষ সময়",
      labels: { safe: "নিরাপদ", soon: "শিগগির ব্যবহার করুন", review: "পর্যালোচনা প্রয়োজন" },
      risks: {
        "DON-1001": {
          level: "safe" as const,
          reason: "৬০°সে-এর উপরে গরম রাখা। গরম খাবার দ্রুত সংগ্রহ করা উচিত।",
        },
        "DON-1011": {
          level: "soon" as const,
          reason: "পাকা ফল। শিগগির সংগ্রহ করা ভালো।",
        },
        "DON-1005": {
          level: "review" as const,
          reason: "ঠান্ডা সংরক্ষণের রেকর্ড সম্পূর্ণ নয়। আগে অ্যাডমিনকে যাচাই করতে হবে।",
        },
      } as Record<string, { level: "safe" | "soon" | "review"; reason: string }>,
    },
    cta: {
      headline:
        "বাড়তি খাবার আছে? এখানে তালিকা করুন, নিবন্ধিত গ্রহীতা সংগ্রহ করতে পারবেন।",
      body: "রেস্তোরাঁ, বেকারি, খামার ও অনুষ্ঠান আয়োজকরা উদ্বৃত্ত খাবার দিতে পারেন। কেউ নিশ্চিত করার আগেই তালিকায় পিকআপের সময় দেখা যায়।",
      primary: "বাড়তি খাবার তালিকা করুন",
      secondary: "খাবার খুঁজুন",
      note: "এটি CSE 327-এর একটি প্রদর্শনী। এই পৃষ্ঠার সংখ্যাগুলো নমুনা তথ্য।",
    },
  },
} as const;

export type HomeCopy = (typeof homeCopy)["en"];

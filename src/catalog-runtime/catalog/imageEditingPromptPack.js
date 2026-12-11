// Founder-requested image editing workflows. Curated instructions, not executed images.
export const imageEditingPromptPackPrompts = [
  {
    "id": "founder.practical.image-editing-enhancement|catalog-v1",
    "title": "Premium Image Enhancement",
    "description": "Refine an existing image without redesigning it.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Improve exposure, color balance, contrast, detail and noise. Preserve composition, subject, palette and natural textures. Check for halos, clipping, oversharpening and invented details. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-background|catalog-v1",
    "title": "Seamless Background Replacement",
    "description": "Replace only the specified environment.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Use the requested background; match perspective, illumination, contact shadows, reflections and depth. Preserve the subject, expression, pose, clothing and proportions. Check hair edges and object boundaries. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-social|catalog-v1",
    "title": "Social Media Visual Redesign",
    "description": "Create platform-appropriate, legible visual layouts.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Use one clear focal point, brand-consistent typography, readable contrast, safe margins and the requested aspect ratio. Preserve the message and brand assets. Evaluate readability at mobile scale; do not promise engagement. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-studio|catalog-v1",
    "title": "Studio-Quality Photography",
    "description": "Improve photographic presentation with natural lighting.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Use controlled soft lighting, plausible shadows and refined color while preserving the subject and natural texture. Avoid reshaping, skin smoothing or appearance judgments. Check product fidelity and color accuracy. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-remove|catalog-v1",
    "title": "Precision Object Removal",
    "description": "Remove explicitly identified distractions.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Remove only the listed objects and reconstruct the affected background using plausible surrounding textures and perspective. Preserve all other elements. Check repeating patterns, edges, shadows and unintended changes. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-expand|catalog-v1",
    "title": "Aspect Ratio Expansion",
    "description": "Extend scenery without stretching or cropping the subject.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Extend the canvas to the requested aspect ratio and place negative space in the requested direction. Continue perspective, textures, horizon and light. Check seams, repeated patterns and geometric distortion. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-typography|catalog-v1",
    "title": "Professional Image Typography",
    "description": "Place supplied copy with accessible hierarchy.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Use the exact approved text, legible contrast, consistent alignment, safe margins and restrained font pairing. Do not obscure the main subject. Verify spelling and all line breaks against the supplied copy. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-cinematic|catalog-v1",
    "title": "Cinematic Color and Lighting",
    "description": "Create a film-inspired treatment with realistic detail.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Develop the requested atmosphere through believable lighting, depth, contrast and color grading. Preserve identity, skin tone, proportions and scene geometry. Check highlight clipping, texture and color shifts. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-infographic|catalog-v1",
    "title": "Professional Infographic",
    "description": "Convert a message into a clear educational visual.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Organize verified information into concise sections, labels, diagrams and accessible typography. Preserve values, units and source meaning. Check every fact and label; do not invent missing data. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-original|catalog-v1",
    "title": "Original Concept Redesign",
    "description": "Develop a distinctive new execution from an idea.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Extract only the objective, message and audience. Create a fresh composition, typography, color and graphics; avoid recognizable copying of the reference design. Check originality, brand fit and clarity. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  },
  {
    "id": "founder.practical.image-editing-universal|catalog-v1",
    "title": "Universal Image Editing Brief",
    "description": "Translate creative intent into a precise edit contract.",
    "pack": "founder-practical-pack",
    "familyId": "founder.practical",
    "clauseIds": [],
    "platform": "chatgpt",
    "stage": "build",
    "modes": [
      "audit-first"
    ],
    "riskLens": "correctness",
    "inputs": [
      "sourceImage",
      "useCase",
      "preserve",
      "requestedChanges",
      "style",
      "aspectRatio",
      "acceptanceCriteria"
    ],
    "status": "curated",
    "version": "catalog-v1",
    "instructions": "Source: [SOURCE_IMAGE]. Use case: [USE_CASE]. Keep: [PRESERVE]. Change: [REQUESTED_CHANGES]. Style: [STYLE]. Output: [ASPECT_RATIO]. Quality: [ACCEPTANCE_CRITERIA]. Specify the output use, what must stay unchanged, exact edits, visual style and mood, output dimensions, and acceptance checks. Identify conflicts before editing. Preserve the source and provide a reviewable result when an image editor is available. Use only images you are permitted to edit. Preserve identity, natural features, consent, brand accuracy and stated invariants. Do not invent product attributes, alter evidence deceptively, remove rights marks, or imply an edited image is an original capture. Do not publish. Report uncertain details and limitations; visual quality must be inspected, not promised. Do not promote body or appearance dissatisfaction. For minors, prioritize privacy, age-appropriate creativity and consent."
  }
];

// Shared definitions keep the browser controls and server validation in sync.
export const studio = {
  ask: ['Document chat','Ask about a PDF, your notes or a photo and follow up.', 'Study'],
  condense: ['Study summaries','Turn your source into key points, notes or a plain-language explanation.', 'Study'],
  practice: ['Interactive quiz','Race the clock, check your score and review mistakes.', 'Study'],
  flash: ['Flashcards','Flip each card and revisit the ones you missed.', 'Study'],
  viva: ['Viva practice','Speak or type your answer and get individual feedback.', 'Study'],
  mind: ['Mind map','Explore a topic through expandable branches.', 'Study'],
  assignment: ['Assignment helper','Build an outline with guiding questions and a checklist.', 'Study'],
  progress: ['Study dashboard','Track quiz results, flashcards and viva practice.', 'Study'],
  analyze: ['Image analyzer','Read a diagram, explain a chart or inspect a photo.', 'Visual'],
  draw: ['Image generator','Create or edit an image, then download it.', 'Visual'],
  convert: ['Code converter','Translate source code and check what changed.', 'Developer'],
  sql: ['SQL generator','Describe a query and choose a database dialect.', 'Developer'],
  resume: ['Resume analyzer','Compare a resume to a role and improve the wording.', 'Professional'],
  translate: ['AI translator','Translate text while preserving tone and formatting.', 'General'],
  web: ['Web search','Research a question with links from Google Search.', 'General'],
}
export const studyModes = ['ask','condense','practice','flash','viva','mind','assignment']
export const settings = {
  condense: {format:['Five key points','Overview','Plain language','Study notes']},
  practice:{count:['5','3','10'],difficulty:['Intermediate','Beginner','Advanced']},
  flash:{count:['5','10','15']},
  viva:{difficulty:['Intermediate','Beginner','Advanced'],count:['3','5']},
  convert:{language:['Java','Python','JavaScript','C++','C','TypeScript','Go','Rust','C#','Kotlin']},
  sql:{dialect:['PostgreSQL','MySQL','SQLite','SQL Server']},
  draw:{style:['Natural','Photograph','Watercolour','Flat illustration','Pencil sketch','3D render','Infographic'],ratio:['1:1','16:9','9:16']},
  translate:{tone:['Keep original','Formal','Conversational']},
}
export const binaryTypes = ['application/pdf','image/png','image/jpeg','image/webp']
export const maxFileBytes = 6 * 1024 * 1024
export const maxSource = 24000

const languages = ['JavaScript', 'Python', 'Java', 'C', 'C++', 'C#', 'TypeScript', 'Go', 'Rust', 'SQL']
const inputLanguage = { key: 'language', label: 'Code language', choices: ['Auto-detect', ...languages] }

export const tools = [
  {
    id: 'quiz-generator',
    name: 'Quiz Generator',
    category: 'Student',
    description: 'Turn a topic or your notes into multiple-choice questions with an answer key.',
    action: 'Generate quiz',
    label: 'Topic or study notes',
    placeholder: 'Paste your lecture notes or enter a topic you want to practise.',
    maxLength: 24000,
    fields: [
      { key: 'count', label: 'Number of questions', choices: ['3', '5', '10'] },
      { key: 'difficulty', label: 'Difficulty', choices: ['Beginner', 'Intermediate', 'Advanced'] },
    ],
    example: 'Binary search works on a sorted array. Compare the target with the middle value, then discard the half that cannot contain it. Each comparison roughly halves the remaining search space, giving O(log n) time.',
  },
  {
    id: 'code-generator',
    name: 'Code Generator',
    category: 'Developer',
    description: 'Describe a task to get an implementation and an example in your chosen language.',
    action: 'Generate code',
    label: 'What should the code do?',
    placeholder: 'Describe the inputs, expected output and any constraints.',
    maxLength: 6000,
    fields: [{ key: 'language', label: 'Output language', choices: languages }],
    example: 'Write a function that removes duplicate numbers from an array and keeps the first occurrence of each number.',
  },
  {
    id: 'code-explainer',
    name: 'Code Explainer',
    category: 'Developer',
    description: 'Walk through a snippet and trace what happens to an example input.',
    action: 'Explain code',
    label: 'Code to explain',
    placeholder: 'Paste the function or snippet you want to understand.',
    maxLength: 24000,
    code: true,
    fields: [
      inputLanguage,
      { key: 'level', label: 'Explanation level', choices: ['Beginner', 'Intermediate', 'Advanced'] },
    ],
    example: 'def running_totals(numbers):\n    totals = []\n    current = 0\n    for number in numbers:\n        current += number\n        totals.append(current)\n    return totals',
  },
  {
    id: 'bug-fixer',
    name: 'Bug Fixer',
    category: 'Developer',
    description: 'Find the cause of a bug and get a corrected snippet with a way to check it.',
    action: 'Find a fix',
    label: 'Code to debug',
    placeholder: 'Paste the smallest piece of code that shows the problem.',
    maxLength: 24000,
    code: true,
    fields: [
      inputLanguage,
      { key: 'symptom', label: 'Error or expected behaviour', maxLength: 2000, multiline: true,
        placeholder: 'Paste an error or describe what you expected to happen.',
        example: 'For [4, 6] I expect 10, but the function returns NaN.' },
    ],
    example: 'function sum(values) {\n  let total = 0;\n  for (let i = 0; i <= values.length; i++) {\n    total += values[i];\n  }\n  return total;\n}',
  },
  {
    id: 'email-generator',
    name: 'Email Generator',
    category: 'Professional',
    description: 'Draft a subject line and email from the details you want to communicate.',
    action: 'Draft email',
    label: 'Email brief',
    placeholder: 'What are you writing about, and what would you like the recipient to do?',
    maxLength: 6000,
    fields: [
      { key: 'recipient', label: 'Recipient', maxLength: 160, placeholder: 'e.g. My project supervisor',
        example: 'Professor Sen, my project supervisor' },
      { key: 'tone', label: 'Tone', choices: ['Professional', 'Friendly', 'Formal'] },
    ],
    example: 'Ask for a 15-minute meeting on Friday to demonstrate my AskAI minor project. Offer to send a short preview beforehand.',
  },
  {
    id: 'text-rewriter',
    name: 'Text Rewriter',
    category: 'Professional',
    description: 'Improve grammar, clarity or tone while keeping your original meaning.',
    action: 'Rewrite text',
    label: 'Original text',
    placeholder: 'Paste the passage you want to improve.',
    maxLength: 24000,
    fields: [{ key: 'goal', label: 'Rewrite goal', choices: ['Improve clarity', 'Fix grammar', 'Make concise', 'Make formal', 'Make conversational'] }],
    example: 'We are writing to let you know that the demo which was planned for Thursday has been moved and will now take place on Friday at 2 pm in Lab 3.',
  },
]

export function findTool(id) {
  return tools.find((tool) => tool.id === id)
}

export function toolDraft(tool, useExample = false) {
  const options = Object.fromEntries(tool.fields.map((field) => [
    field.key, field.choices ? field.choices[0] : (useExample && field.example) || '',
  ]))
  return { message: useExample ? tool.example : '', options }
}

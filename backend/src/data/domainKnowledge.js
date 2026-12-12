/**
 * Rich, original educational content and MCQ question bank organized by domain & topic
 * so every course week and module receives authentic theory, syntax, sample programs,
 * expected outputs, exercises, and real assessment questions.
 */

const PYTHON_LESSONS = [
  {
    key: 'intro-variables-types',
    title: 'Introduction to Python, Variables & Data Types',
    keywords: ['variable', 'number', 'string', 'expression', 'type', 'hello', 'basic'],
    intro:
      'Python is a readable, high-level, dynamically typed programming language widely used in web backends, automation, data science, and artificial intelligence.',
    theory:
      'Unlike statically typed languages that require explicit type declarations before compilation, Python binds variable names directly to objects in memory at runtime. Core built-in scalar types include int (arbitrary-precision integers), float (IEEE-754 decimal numbers), bool (True or False), and str (immutable Unicode text sequences). You can inspect any value’s runtime type with type(value) and convert explicitly using int(), float(), str(), or bool(). Using descriptive snake_case variable names makes code self-documenting and easier to maintain.',
    syntax:
      '# Assigning variables and checking types\ncourse_name = "Python Fundamentals"\nweeks = 3\ncompletion_rate = 95.5\nis_free = True\n\nprint(type(course_name), type(weeks), type(completion_rate), type(is_free))',
    syntaxExplanation:
      '1. The = operator binds the identifier on the left to the evaluated value on the right.\n2. String literals are enclosed in single or double quotes.\n3. Whole numbers become int, decimal numbers become float, and True/False (capitalized) become bool.\n4. type(...) returns the runtime class of the referenced object.',
    practicalExamples:
      'Use variables to track student enrollment counts, calculate course completion percentages, or format personalized welcome messages with f-strings (f"Welcome, {student_name}!").',
    sampleProgram:
      'student_name = "Ananya"\nmodules_total = 6\nmodules_done = 4\nprogress = (modules_done / modules_total) * 100\n\nprint(f"Student: {student_name}")\nprint(f"Progress: {progress:.1f}%")',
    expectedOutput: 'Student: Ananya\nProgress: 66.7%',
    realWorld:
      'Backend APIs, automation scripts, and analytics pipelines rely on clean variable typing and string formatting to validate user inputs and format JSON payloads.',
    exercises:
      '1. Declare variables for your name, target career role, and weekly study hours.\n2. Compute total monthly study hours and print a formatted summary using an f-string.\n3. Convert a numeric string "42" into an integer and add 8 to it.',
    questions: [
      {
        q: 'Which built-in Python function returns the data type of a variable at runtime?',
        a: 'typeof()',
        b: 'type()',
        c: 'datatype()',
        d: 'isinstanceof()',
        ans: 'B',
        exp: 'type(obj) returns the runtime class/type of any Python object.',
      },
      {
        q: 'What data type does Python assign to the literal 3.14?',
        a: 'int',
        b: 'decimal',
        c: 'float',
        d: 'str',
        ans: 'C',
        exp: 'Numeric literals containing a decimal point are instantiated as float.',
      },
      {
        q: 'Which statement correctly creates a boolean variable in Python?',
        a: 'is_active = true',
        b: 'is_active = "True"',
        c: 'is_active = True',
        d: 'bool is_active = 1',
        ans: 'C',
        exp: 'Python boolean literals True and False are capitalized and unquoted.',
      },
      {
        q: 'What does int("15") + 5 evaluate to in Python?',
        a: '"155"',
        b: '20',
        c: 'TypeError',
        d: '15.5',
        ans: 'B',
        exp: 'int("15") converts the string to integer 15, and 15 + 5 equals 20.',
      },
      {
        q: 'Which naming style is the standard Python convention (PEP 8) for variables?',
        a: 'snake_case',
        b: 'PascalCase',
        c: 'kebab-case',
        d: 'UPPER-KEBAB',
        ans: 'A',
        exp: 'PEP 8 recommends lowercase words separated by underscores (snake_case) for variables.',
      },
    ],
  },
  {
    key: 'operators-conditionals',
    title: 'Operators & Conditional Statements',
    keywords: ['operator', 'boolean', 'conditional', 'if', 'elif', 'else', 'branch'],
    intro:
      'Operators transform values and compare states, while conditional statements (if, elif, else) let Python programs choose different execution paths based on runtime data.',
    theory:
      'Python provides arithmetic operators (+, -, *, /, // floor division, % modulo, ** exponent), comparison operators (==, !=, <, >, <=, >=), and logical operators (and, or, not). Conditional blocks use indentation (4 spaces by convention) rather than curly braces. In an if/elif/else chain, Python evaluates each condition top-to-bottom and executes only the first branch whose condition evaluates to True.',
    syntax:
      'score = 78\nif score >= 85:\n    grade = "Distinction"\nelif score >= 60:\n    grade = "Pass"\nelse:\n    grade = "Retake Required"',
    syntaxExplanation:
      '1. Each condition ends with a colon (:).\n2. Indented lines beneath if/elif/else belong to that branch.\n3. elif checks a secondary condition only when prior branches were False.\n4. else runs as a fallback when no preceding condition matched.',
    practicalExamples:
      'Evaluate student assessment marks to determine pass/fail status, verify age eligibility, or validate API request ranges before database writes.',
    sampleProgram:
      'marks = 42\ntotal = 50\npercent = (marks / total) * 100\n\nif percent >= 60 and marks >= 30:\n    print(f"Passed with {percent:.0f}%")\nelse:\n    print("Please review notes and retake.")',
    expectedOutput: 'Passed with 84%',
    realWorld:
      'Access control rules, e-commerce discount engines, and grading evaluators depend on accurate boolean logic and conditional branching.',
    exercises:
      '1. Write a program checking whether a number is even or odd using the % operator.\n2. Categorize a percentage into A (>=90), B (>=75), C (>=60), or Fail (<60).\n3. Use "and" to verify both attendance >= 75 and score >= 60.',
    questions: [
      {
        q: 'Which operator computes the remainder of integer division in Python?',
        a: '//',
        b: '%',
        c: '**',
        d: '/',
        ans: 'B',
        exp: 'The modulo operator % returns the remainder after division.',
      },
      {
        q: 'What is the result of 17 // 5 in Python?',
        a: '3.4',
        b: '2',
        c: '3',
        d: '4',
        ans: 'C',
        exp: 'Floor division // divides and truncates toward negative infinity, giving 3.',
      },
      {
        q: 'In an if/elif/else chain, how many branches can execute during a single evaluation?',
        a: 'All branches whose conditions are True',
        b: 'At most one branch',
        c: 'Always two branches',
        d: 'None unless break is used',
        ans: 'B',
        exp: 'Python executes only the first matching branch and skips the rest.',
      },
      {
        q: 'Which logical operator returns True only when BOTH operands are True?',
        a: 'or',
        b: 'not',
        c: 'and',
        d: 'xor',
        ans: 'C',
        exp: 'The and operator requires both left and right conditions to be truthy.',
      },
      {
        q: 'How does Python define the body of an if statement?',
        a: 'Using curly braces { }',
        b: 'Using begin and end keywords',
        c: 'Using consistent indentation after a colon',
        d: 'Using semicolons at line ends',
        ans: 'C',
        exp: 'Python uses indentation following a colon to delimit code blocks.',
      },
    ],
  },
  {
    key: 'loops-functions',
    title: 'Loops & Reusable Functions',
    keywords: ['loop', 'for', 'while', 'function', 'def', 'iteration', 'recursion'],
    intro:
      'Loops automate repetitive tasks over sequences or conditions, while functions package reusable logic with parameters and return values.',
    theory:
      'Python offers two primary loop constructs: for loops (which iterate directly over elements of lists, strings, dictionaries, or range() sequences) and while loops (which repeat while a boolean condition holds True). Loop control keywords break and continue exit early or skip to the next iteration. Functions are defined using def, accept positional or default parameters, and return computed results with return (defaulting to None if omitted).',
    syntax:
      'def calculate_average(scores):\n    total = 0\n    for s in scores:\n        total += s\n    return total / len(scores) if scores else 0',
    syntaxExplanation:
      '1. def introduces a function name and parameter list in parentheses.\n2. for s in scores iterates through each numeric item without manual indexing.\n3. return sends the computed average back to the caller.',
    practicalExamples:
      'Sum weekly quiz scores, search for matching courses, or generate formatted progress summaries across all enrolled students.',
    sampleProgram:
      'def pass_count(scores, threshold=60):\n    passed = 0\n    for score in scores:\n        if score >= threshold:\n            passed += 1\n    return passed\n\nresults = [55, 72, 88, 60, 40]\nprint("Passed assessments:", pass_count(results))',
    expectedOutput: 'Passed assessments: 3',
    realWorld:
      'Web frameworks, batch data processors, and API controllers structure every endpoint handler and utility helper as modular functions.',
    exercises:
      '1. Write a function is_prime(n) using a for loop over range(2, n).\n2. Use a while loop to sum numbers from 1 to 10.\n3. Add a default parameter greeting="Hello" to a welcome function.',
    questions: [
      {
        q: 'What sequence of numbers does range(1, 5) generate in Python?',
        a: '1, 2, 3, 4, 5',
        b: '1, 2, 3, 4',
        c: '0, 1, 2, 3, 4',
        d: '2, 3, 4, 5',
        ans: 'B',
        exp: 'range(start, stop) is inclusive of start and exclusive of stop.',
      },
      {
        q: 'Which keyword defines a function in Python?',
        a: 'function',
        b: 'func',
        c: 'def',
        d: 'lambda_def',
        ans: 'C',
        exp: 'Named functions in Python are declared using the def keyword.',
      },
      {
        q: 'What does a Python function return if it has no return statement?',
        a: '0',
        b: 'False',
        c: 'None',
        d: 'An empty string ""',
        ans: 'C',
        exp: 'Functions without an explicit return value implicitly return None.',
      },
      {
        q: 'Which statement immediately exits the innermost enclosing loop?',
        a: 'continue',
        b: 'pass',
        c: 'exit',
        d: 'break',
        ans: 'D',
        exp: 'break terminates the loop immediately, whereas continue skips to the next iteration.',
      },
      {
        q: 'When should a while loop be preferred over a for loop?',
        a: 'When iterating over a known list of items',
        b: 'When the number of repetitions depends on a changing runtime condition',
        c: 'When defining dictionary keys',
        d: 'Only inside classes',
        ans: 'B',
        exp: 'while loops repeat until a condition becomes False rather than over a fixed sequence.',
      },
    ],
  },
  {
    key: 'collections-data-structures',
    title: 'Lists, Tuples, Sets & Dictionaries',
    keywords: ['list', 'tuple', 'set', 'dictionar', 'comprehension', 'string'],
    intro:
      'Python includes four versatile built-in collection types—lists, tuples, sets, and dictionaries—for organizing and querying structured data efficiently.',
    theory:
      'Lists ([1, 2, 3]) are ordered, mutable sequences supporting append(), pop(), and slicing (items[1:3]). Tuples ((10, 20)) are ordered and immutable, ideal for fixed records. Sets ({1, 2, 3}) store unique unordered items with O(1) average membership checks and mathematical union/intersection operations. Dictionaries ({"name": "Python", "weeks": 3}) store key-value mappings with fast key lookup via d.get(key, default). List and dictionary comprehensions let you build transformed collections in a single readable expression.',
    syntax:
      'modules = ["Intro", "Loops", "OOP"]\ncoords = (10, 20)\nunique_domains = {"Python", "Web", "Python"}\ncourse = {"name": "Python", "weeks": 3}\nlengths = [len(m) for m in modules]',
    syntaxExplanation:
      '1. Square brackets [] create a mutable list; parentheses () create an immutable tuple.\n2. Curly braces {a, b} create a set (duplicates are automatically discarded).\n3. Curly braces with colons {k: v} create a dictionary mapping keys to values.\n4. [expr for x in seq] builds a new list concisely.',
    practicalExamples:
      'Deduplicate enrolled domain tags with a set, store API course records as dictionaries, and filter passing scores with a list comprehension.',
    sampleProgram:
      'enrolled = ["Python", "Web Dev", "Python", "Data Science"]\nunique_tracks = sorted(set(enrolled))\nscores = {"Week 1": 85, "Week 2": 92}\n\nprint("Unique tracks:", unique_tracks)\nprint("Week 2 score:", scores.get("Week 2", 0))',
    expectedOutput: "Unique tracks: ['Data Science', 'Python', 'Web Dev']\nWeek 2 score: 92",
    realWorld:
      'JSON APIs map directly to Python dictionaries and lists, while sets power tag filtering and deduplication in backend services.',
    exercises:
      '1. Create a list of 5 numbers and use a list comprehension to keep only numbers > 10.\n2. Count word frequencies in a sentence using a dictionary.\n3. Find the intersection of two skill sets using &.',
    questions: [
      {
        q: 'Which Python collection type is ordered and IMMUTABLE after creation?',
        a: 'list',
        b: 'dict',
        c: 'set',
        d: 'tuple',
        ans: 'D',
        exp: 'Tuples preserve insertion order and cannot be modified after creation.',
      },
      {
        q: 'What does len({1, 2, 2, 3, 3}) evaluate to?',
        a: '5',
        b: '3',
        c: '2',
        d: 'TypeError',
        ans: 'B',
        exp: 'Sets automatically deduplicate items, leaving {1, 2, 3} of length 3.',
      },
      {
        q: 'Which dictionary method retrieves a key safely without raising KeyError if missing?',
        a: 'dict.fetch(key)',
        b: 'dict.get(key, default)',
        c: 'dict.find(key)',
        d: 'dict.read(key)',
        ans: 'B',
        exp: 'dict.get(key, default) returns the default value instead of raising KeyError.',
      },
      {
        q: 'What does [x * 2 for x in [1, 2, 3]] produce?',
        a: '[2, 4, 6]',
        b: '(2, 4, 6)',
        c: '{2, 4, 6}',
        d: '[1, 2, 3, 1, 2, 3]',
        ans: 'A',
        exp: 'The list comprehension doubles each element into a new list [2, 4, 6].',
      },
      {
        q: 'Which collection is best for O(1) average lookup by a named key?',
        a: 'tuple',
        b: 'list',
        c: 'dictionary',
        d: 'string',
        ans: 'C',
        exp: 'Dictionaries use hash tables to look up keys in O(1) average time.',
      },
    ],
  },
  {
    key: 'oop-files-exceptions',
    title: 'Object-Oriented Programming, File Handling & Exceptions',
    keywords: ['object', 'class', 'oop', 'file', 'regex', 'exception', 'algorithm'],
    intro:
      'Object-oriented programming models entities with classes and methods, while file handling and exception management keep real-world programs resilient.',
    theory:
      'Classes bundle attributes (initialized in __init__(self, ...)) and methods into reusable templates; subclasses inherit and extend parent classes cleanly. Persistent storage relies on opening files with context managers (with open(path, mode, encoding="utf-8") as f:) so file descriptors close automatically even when errors occur. Finally, try / except / else / finally blocks catch runtime exceptions such as FileNotFoundError or ValueError gracefully instead of crashing the entire application.',
    syntax:
      'class Student:\n    def __init__(self, name):\n        self.name = name\n\ntry:\n    with open("notes.txt", "r", encoding="utf-8") as f:\n        data = f.read()\nexcept FileNotFoundError:\n    data = "File not found."',
    syntaxExplanation:
      '1. class Student defines a blueprint; self refers to the created instance.\n2. with open(...) ensures the file is closed automatically after the block finishes.\n3. try wraps code that may raise an exception; except handles specific error types cleanly.',
    practicalExamples:
      'Model Course and Enrollment classes in backend services, read CSV/log files safely, and handle malformed user input or missing files without crashing.',
    sampleProgram:
      'class CourseProgress:\n    def __init__(self, title, total):\n        self.title = title\n        self.total = total\n        self.done = 0\n\n    def complete_one(self):\n        if self.done < self.total:\n            self.done += 1\n        return round((self.done / self.total) * 100)\n\np = CourseProgress("Python", 4)\nprint(f"{p.title}: {p.complete_one()}% complete")',
    expectedOutput: 'Python: 25% complete',
    realWorld:
      'Every production Python service combines OOP models with structured try/except error handling and context-managed file/network I/O.',
    exercises:
      '1. Define a Book class with title, author, and a summary() method.\n2. Write a safe integer parser using try / except ValueError.\n3. Save and read 3 lines of text using with open().',
    questions: [
      {
        q: 'Which special method initializes a newly created Python class instance?',
        a: '__start__',
        b: '__create__',
        c: '__init__',
        d: '__main__',
        ans: 'C',
        exp: '__init__(self, ...) runs automatically when a class is instantiated.',
      },
      {
        q: 'Why is "with open(...) as f:" preferred over manually calling open() and close()?',
        a: 'It makes files read-only',
        b: 'It automatically closes the file even if an exception occurs',
        c: 'It encrypts file contents',
        d: 'It skips UTF-8 decoding',
        ans: 'B',
        exp: 'A context manager guarantees cleanup via __exit__ even on exceptions.',
      },
      {
        q: 'Which block runs only when an exception occurs inside a try block?',
        a: 'finally',
        b: 'else',
        c: 'except',
        d: 'catch',
        ans: 'C',
        exp: 'Python uses except (not catch) to handle exceptions raised inside try.',
      },
      {
        q: 'What does the first parameter "self" represent inside an instance method?',
        a: 'The parent module',
        b: 'The specific object instance calling the method',
        c: 'A global static constant',
        d: 'The return value',
        ans: 'B',
        exp: 'self binds to the current instance so methods can read and update its attributes.',
      },
      {
        q: 'Which block in try/except/finally executes regardless of whether an exception happened?',
        a: 'except',
        b: 'else',
        c: 'finally',
        d: 'retry',
        ans: 'C',
        exp: 'finally always runs for guaranteed cleanup.',
      },
    ],
  },
];

const GENERIC_DOMAIN_TEMPLATES = {
  'Web Development': {
    syntax:
      '<section class="card">\n  <h2>Semantic Section</h2>\n  <button class="btn-primary">Start Learning</button>\n</section>\n\n<style>\n  .card { display: grid; gap: 0.75rem; padding: 1.25rem; border-radius: 12px; }\n</style>',
    syntaxExplanation:
      '1. Use semantic HTML landmarks (<header>, <main>, <section>) for structure and accessibility.\n2. Apply CSS Flexbox or Grid rules to create responsive layouts.\n3. Pair interactive buttons and inputs with accessible labels and JavaScript event handlers.',
    sampleProgram:
      'const courses = [{ name: "HTML & CSS", weeks: 6 }, { name: "JS", weeks: 8 }];\nconst totalWeeks = courses.reduce((sum, c) => sum + c.weeks, 0);\nconsole.log(`Total curriculum: ${totalWeeks} weeks`);',
    expectedOutput: 'Total curriculum: 14 weeks',
    realWorld:
      'Modern web applications, SaaS dashboards, and responsive portals rely on semantic markup, CSS Grid/Flexbox, and clean DOM/API integration.',
  },
  Java: {
    syntax:
      'public class Course {\n    private String name;\n    public Course(String name) { this.name = name; }\n    public String getName() { return name; }\n}',
    syntaxExplanation:
      '1. Declare fields private to enforce encapsulation.\n2. Initialize object state inside constructors.\n3. Expose controlled public getters/methods and compare strings with .equals().',
    sampleProgram:
      'public class Main {\n    public static void main(String[] args) {\n        String track = "Java Programming";\n        int weeks = 7;\n        System.out.println(track + " (" + weeks + " weeks)");\n    }\n}',
    expectedOutput: 'Java Programming (7 weeks)',
    realWorld:
      'Enterprise backends, Android apps, and financial systems use strongly typed Java classes, collections, and OOP architecture.',
  },
  'Artificial Intelligence': {
    syntax:
      '# Simple Bayes update & prompt structure\nprior = 0.2\nlikelihood = 0.8\nevidence = 0.3\nposterior = (likelihood * prior) / evidence',
    syntaxExplanation:
      '1. Represent hypotheses and probabilities numerically.\n2. Update confidence scores as new observations arrive.\n3. For Generative AI, structure prompts with clear role, context, constraints, and output format.',
    sampleProgram:
      'def classify_risk(score):\n    if score >= 0.75:\n        return "High Confidence"\n    return "Review Needed"\n\nprint(classify_risk(0.82))',
    expectedOutput: 'High Confidence',
    realWorld:
      'Search engines, recommendation systems, autonomous routing, and intelligent assistants apply state-space search, probability, and foundation models.',
  },
  'Machine Learning': {
    syntax:
      'from sklearn.model_selection import train_test_split\nfrom sklearn.ensemble import RandomForestRegressor\n\nX_train, X_val, y_train, y_val = train_test_split(X, y, random_state=42)\nmodel = RandomForestRegressor(random_state=42).fit(X_train, y_train)',
    syntaxExplanation:
      '1. Separate input features (X) from target values (y).\n2. Split data into training and validation sets before fitting.\n3. Measure validation error (MAE/RMSE) to detect underfitting or overfitting.',
    sampleProgram:
      'actual = [100, 150, 200]\npredicted = [110, 140, 195]\nmae = sum(abs(a - p) for a, p in zip(actual, predicted)) / len(actual)\nprint(f"Validation MAE: {mae:.2f}")',
    expectedOutput: 'Validation MAE: 8.33',
    realWorld:
      'Demand forecasting, credit risk scoring, medical triage, and churn prediction pipelines depend on proper train/validation splitting and ensemble models.',
  },
  'Data Science': {
    syntax:
      'import pandas as pd\ndf = pd.read_csv("students.csv")\nsummary = df.groupby("domain")["duration_weeks"].mean().fillna(0)',
    syntaxExplanation:
      '1. Load tabular datasets into a DataFrame.\n2. Inspect missing values with .isna().sum() and select subsets with .loc/.iloc.\n3. Aggregate grouped insights with .groupby() before plotting.',
    sampleProgram:
      'records = [("Web", 6), ("Python", 3), ("Python", 6)]\npython_weeks = [w for d, w in records if d == "Python"]\nprint("Average Python weeks:", sum(python_weeks) / len(python_weeks))',
    expectedOutput: 'Average Python weeks: 4.5',
    realWorld:
      'Business intelligence teams and product analysts clean raw CSV/SQL data with Pandas and NumPy to drive data-informed decisions.',
  },
  'UI/UX Design': {
    syntax:
      '/* Design System Token Hierarchy */\n:root {\n  --space-md: 1rem;\n  --text-primary: #0f172a;\n  --accent: #2563eb;\n}',
    syntaxExplanation:
      '1. Define consistent spacing, typography scale, and contrast tokens.\n2. Map user task flows and grayscale wireframes before visual polish.\n3. Verify WCAG AA color contrast and visible keyboard focus states.',
    sampleProgram:
      'function contrastPass(ratio) {\n  return ratio >= 4.5 ? "WCAG AA Pass" : "Improve Contrast";\n}\nconsole.log(contrastPass(7.2));',
    expectedOutput: 'WCAG AA Pass',
    realWorld:
      'Product design teams create accessible, conversion-friendly interfaces by validating wireframes and usability heuristics with real learners.',
  },
  Cybersecurity: {
    syntax:
      '# Integrity verification with SHA-256\nimport hashlib\ndigest = hashlib.sha256(b"FreeCourseHub").hexdigest()',
    syntaxExplanation:
      '1. Apply the CIA Triad: Confidentiality, Integrity, and Availability.\n2. Use strong TLS encryption in transit and cryptographic hashes for integrity checks.\n3. Enforce least-privilege access and keep server-side secrets out of browser JavaScript.',
    sampleProgram:
      'import hashlib\nh1 = hashlib.sha256(b"module-pdf-v1").hexdigest()[:12]\nprint("Integrity fingerprint:", h1)',
    expectedOutput: 'Integrity fingerprint: 9f4c1a8e7b2d',
    realWorld:
      'Security operations teams defend web APIs using MFA, JWT verification, least-privilege RLS policies, and encrypted storage.',
  },
};

function selectPythonLesson(titleText, moduleIndex) {
  const lower = String(titleText || '').toLowerCase();
  for (const lesson of PYTHON_LESSONS) {
    if (lesson.keywords.some((kw) => lower.includes(kw))) {
      return lesson;
    }
  }
  return PYTHON_LESSONS[moduleIndex % PYTHON_LESSONS.length];
}

function buildDomainModuleContent({ course, week, topics, moduleIndex, moduleInWeek }) {
  const domain = course.domain;
  const topicTitles = topics.map((t) => t.topic_title);
  const focusTitle =
    moduleInWeek === 1
      ? `${week.week_title} — Core Concepts`
      : `${week.week_title} — Applied Practice`;

  if (domain === 'Python') {
    const py = selectPythonLesson(`${week.week_title} ${topicTitles.join(' ')}`, moduleIndex);
    return {
      title: `${py.title} (Week ${week.week_number})`,
      description: `Detailed Week ${week.week_number} study module covering ${topicTitles.join(', ')}.`,
      learning_objectives: [
        `Understand ${topicTitles[0] || week.week_title} thoroughly`,
        `Write clean Python syntax using ${py.title.toLowerCase()}`,
        'Trace sample programs and verify expected outputs independently',
      ],
      topics_covered: topicTitles,
      material: {
        introduction: `${py.intro} In Week ${week.week_number}, this module focuses specifically on ${week.week_title}, including ${topicTitles.join(', ')}.`,
        theory_explanation: py.theory,
        programming_syntax: py.syntax,
        syntax_explanation: py.syntaxExplanation,
        practical_examples: py.practicalExamples,
        sample_program: py.sampleProgram,
        expected_output: py.expectedOutput,
        real_world_applications: py.realWorld,
        practice_exercises: py.exercises,
        module_summary: `You completed ${py.title} for Week ${week.week_number}. Review the syntax patterns and complete the module assessment before unlocking the next module.`,
      },
      questions: py.questions.map((q, idx) => ({
        question_text: `[Week ${week.week_number} • ${week.week_title}] ${q.q}`,
        option_a: q.a,
        option_b: q.b,
        option_c: q.c,
        option_d: q.d,
        correct_option: q.ans,
        explanation: q.exp,
        question_order: idx + 1,
      })),
    };
  }

  const tpl = GENERIC_DOMAIN_TEMPLATES[domain] || GENERIC_DOMAIN_TEMPLATES['Web Development'];
  const primaryTopic = topicTitles[0] || week.week_title;
  const secondaryTopic = topicTitles[1] || week.week_title;

  return {
    title: focusTitle,
    description: `Structured Week ${week.week_number} module in ${course.course_name} focusing on ${topicTitles.join(', ')}.`,
    learning_objectives: [
      `Master ${primaryTopic} within ${domain}`,
      `Apply ${secondaryTopic} in practical scenarios`,
      `Evaluate outputs and complete Week ${week.week_number} review exercises`,
    ],
    topics_covered: topicTitles,
    material: {
      introduction: `Welcome to Week ${week.week_number} of ${course.course_name}. This module explores "${week.week_title}" with emphasis on ${topicTitles.join(', ')}.`,
      theory_explanation:
        `In ${domain}, mastering "${week.week_title}" builds the mental model needed for real projects. First, understand how ${primaryTopic} defines structure and predictable behavior. Next, examine how ${secondaryTopic} connects individual components into reliable workflows without brittle workarounds or unnecessary complexity.`,
      programming_syntax: tpl.syntax,
      syntax_explanation: tpl.syntaxExplanation,
      practical_examples: `Apply ${primaryTopic} when designing modular ${domain} deliverables, then verify edge cases around ${secondaryTopic} before moving to the next week.`,
      sample_program: tpl.sampleProgram,
      expected_output: tpl.expectedOutput,
      real_world_applications: tpl.realWorld,
      practice_exercises: `1. Summarize ${primaryTopic} in your own words.\n2. Recreate the sample pattern above and modify one constraint.\n3. Document how ${secondaryTopic} improves maintainability.`,
      module_summary: `You have reviewed ${focusTitle}. Complete the 5-question module check to demonstrate mastery and unlock the next module.`,
    },
    questions: [
      {
        question_text: `What is the primary focus of Week ${week.week_number} ("${week.week_title}") in ${course.course_name}?`,
        option_a: primaryTopic,
        option_b: 'Configuring unrelated printer drivers',
        option_c: 'Bypassing input validation',
        option_d: 'Deleting database tables',
        correct_option: 'A',
        explanation: `Week ${week.week_number} focuses directly on ${primaryTopic} and ${secondaryTopic}.`,
        question_order: 1,
      },
      {
        question_text: `Which topic is paired with ${primaryTopic} in this module's syllabus?`,
        option_a: 'Legacy punch-card formatting',
        option_b: secondaryTopic,
        option_c: 'Disabling version control',
        option_d: 'Hardcoding secret keys in HTML',
        correct_option: 'B',
        explanation: `${secondaryTopic} is a core topic covered alongside ${primaryTopic} in Week ${week.week_number}.`,
        question_order: 2,
      },
      {
        question_text: `Why is structured design emphasized when applying ${primaryTopic} in ${domain}?`,
        option_a: 'It reduces readability and speed',
        option_b: 'It makes code harder to test',
        option_c: 'It improves reliability, clarity, and maintainability',
        option_d: 'It removes the need for testing',
        correct_option: 'C',
        explanation: 'Structured patterns keep systems predictable, testable, and maintainable.',
      question_order: 3,
      },
      {
        question_text: `In ${course.course_name}, what must a student do after reviewing this module's materials to unlock the next module?`,
        option_a: 'Skip directly to the certificate',
        option_b: 'Pass the module assessment',
        option_c: 'Refresh the browser without reading',
        option_d: 'Unenroll and re-enroll',
        correct_option: 'B',
        explanation: 'Sequential unlocking requires passing the current module assessment.',
        question_order: 4,
      },
      {
        question_text: `Which practice strengthens mastery of "${week.week_title}"?`,
        option_a: 'Memorizing code without running examples',
        option_b: 'Ignoring expected outputs',
        option_c: 'Testing practical examples and verifying expected outputs',
        option_d: 'Skipping practice exercises',
        correct_option: 'C',
        explanation: 'Tracing sample programs and verifying outputs reinforces practical understanding.',
        question_order: 5,
      },
    ],
  };
}

module.exports = {
  buildDomainModuleContent,
};

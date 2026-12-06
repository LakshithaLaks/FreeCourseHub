-- =============================================================================
-- FreeCourse Hub — Revised Supabase Schema & Seed Script
-- Review and run this script manually in your Supabase SQL Editor.
--
-- Safety guarantees:
--   - Does NOT drop existing tables
--   - Does NOT delete existing `public.courses` records
--   - Uses IF NOT EXISTS and ON CONFLICT DO NOTHING
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Courses Table (Preserves existing table and columns)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  provider TEXT NOT NULL CHECK (char_length(trim(provider)) > 0),
  domain TEXT NOT NULL CHECK (char_length(trim(domain)) > 0),
  description TEXT,
  duration_weeks INTEGER NOT NULL DEFAULT 4 CHECK (duration_weeks >= 3 AND duration_weeks <= 8),
  certificate_available BOOLEAN NOT NULL DEFAULT false,
  course_image TEXT,
  enrollment_link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_domain ON public.courses (domain);
CREATE INDEX IF NOT EXISTS idx_courses_created_at ON public.courses (created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. Course Weeks Table (Weekly syllabus sections per course)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  week_title TEXT NOT NULL CHECK (char_length(trim(week_title)) > 0),
  CONSTRAINT uq_course_weeks_course_week UNIQUE (course_id, week_number)
);

CREATE INDEX IF NOT EXISTS idx_course_weeks_course_id
  ON public.course_weeks (course_id, week_number ASC);

-- -----------------------------------------------------------------------------
-- 3. Course Topics Table (Ordered topic headings per week)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id UUID NOT NULL REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  topic_title TEXT NOT NULL CHECK (char_length(trim(topic_title)) > 0),
  topic_order INTEGER NOT NULL CHECK (topic_order >= 1),
  CONSTRAINT uq_course_topics_week_order UNIQUE (week_id, topic_order)
);

CREATE INDEX IF NOT EXISTS idx_course_topics_week_id
  ON public.course_topics (week_id, topic_order ASC);

-- -----------------------------------------------------------------------------
-- 4. Row Level Security (Backend accesses tables via SUPABASE_SERVICE_ROLE_KEY)
-- -----------------------------------------------------------------------------
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_topics ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 5. Seed 12 Sample Courses (Only runs if `public.courses` is empty)
-- -----------------------------------------------------------------------------
INSERT INTO public.courses (
  title,
  provider,
  domain,
  description,
  duration_weeks,
  certificate_available,
  course_image,
  enrollment_link
)
SELECT
  seed.title,
  seed.provider,
  seed.domain,
  seed.description,
  seed.duration_weeks,
  seed.certificate_available,
  seed.course_image,
  seed.enrollment_link
FROM (
  VALUES
    (
      'Responsive Web Design',
      'freeCodeCamp',
      'Web Development',
      'Learn HTML5, CSS3, Flexbox, CSS Grid, and responsive accessibility principles by building practical web projects.',
      6,
      true,
      'https://placehold.co/600x360/1e40af/ffffff.png?text=Responsive+Web+Design',
      'https://www.freecodecamp.org/learn/2022/responsive-web-design/'
    ),
    (
      'JavaScript Algorithms and Data Structures',
      'freeCodeCamp',
      'Web Development',
      'Master core JavaScript fundamentals, ES6 syntax, functional programming, DOM manipulation, and algorithmic problem solving.',
      8,
      true,
      'https://placehold.co/600x360/1d4ed8/ffffff.png?text=JavaScript+Algorithms',
      'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures-v8/'
    ),
    (
      'Scientific Computing with Python',
      'freeCodeCamp',
      'Python',
      'Build a strong foundation in Python syntax, data structures, loops, functions, object-oriented programming, and scripting.',
      6,
      true,
      'https://placehold.co/600x360/2563eb/ffffff.png?text=Python+Computing',
      'https://www.freecodecamp.org/learn/scientific-computing-with-python/'
    ),
    (
      'Python for Beginners',
      'Kaggle Learn',
      'Python',
      'A concise hands-on introduction to Python variables, functions, booleans, lists, loops, dictionaries, and working with external libraries.',
      3,
      true,
      'https://placehold.co/600x360/1e3a8a/ffffff.png?text=Kaggle+Python',
      'https://www.kaggle.com/learn/python'
    ),
    (
      'Java Programming I',
      'University of Helsinki (MOOC.fi)',
      'Java',
      'Learn Java basics, control flow, methods, lists, strings, and object-oriented programming through interactive exercises.',
      7,
      true,
      'https://placehold.co/600x360/1d4ed8/ffffff.png?text=Java+Programming+I',
      'https://java-programming.mooc.fi/'
    ),
    (
      'Elements of AI: Introduction to AI',
      'University of Helsinki & MinnaLearn',
      'Artificial Intelligence',
      'Understand what artificial intelligence is, how AI systems solve real-world problems, and the societal implications of AI.',
      6,
      true,
      'https://placehold.co/600x360/2563eb/ffffff.png?text=Elements+of+AI',
      'https://www.elementsofai.com/'
    ),
    (
      'Introduction to Generative AI',
      'Google Cloud Skills Boost',
      'Artificial Intelligence',
      'Explore foundational generative AI concepts, large language models, prompt basics, and responsible AI practices.',
      3,
      false,
      'https://placehold.co/600x360/1e40af/ffffff.png?text=Generative+AI+Intro',
      'https://www.cloudskillsboost.google/course_templates/536'
    ),
    (
      'Intro to Machine Learning',
      'Kaggle Learn',
      'Machine Learning',
      'Learn how machine learning models work, build decision trees and random forests with scikit-learn, and validate model accuracy.',
      4,
      true,
      'https://placehold.co/600x360/1e3a8a/ffffff.png?text=Intro+to+ML',
      'https://www.kaggle.com/learn/intro-to-machine-learning'
    ),
    (
      'Pandas & Data Manipulation',
      'Kaggle Learn',
      'Data Science',
      'Work with tabular datasets in Python using Pandas DataFrames, indexing, grouping, sorting, and cleaning missing values.',
      3,
      true,
      'https://placehold.co/600x360/1d4ed8/ffffff.png?text=Pandas+Data+Science',
      'https://www.kaggle.com/learn/pandas'
    ),
    (
      'Data Analysis with Python',
      'freeCodeCamp',
      'Data Science',
      'Analyze real datasets with NumPy, Pandas, Matplotlib, and Seaborn while practicing exploratory data analysis techniques.',
      6,
      true,
      'https://placehold.co/600x360/2563eb/ffffff.png?text=Data+Analysis+Python',
      'https://www.freecodecamp.org/learn/data-analysis-with-python/'
    ),
    (
      'UI/UX Design for Beginners',
      'Great Learning Academy',
      'UI/UX Design',
      'Learn user research fundamentals, wireframing, visual hierarchy, prototyping, and usability testing principles for web and mobile interfaces.',
      4,
      false,
      'https://placehold.co/600x360/1e40af/ffffff.png?text=UI+UX+Design',
      'https://www.mygreatlearning.com/academy/learn-for-free/courses/ui-ux'
    ),
    (
      'Introduction to Cybersecurity',
      'Cisco Networking Academy',
      'Cybersecurity',
      'Discover cyber threat landscapes, network defense fundamentals, data privacy best practices, and introductory security operations.',
      5,
      true,
      'https://placehold.co/600x360/1e3a8a/ffffff.png?text=Cybersecurity+Intro',
      'https://www.netacad.com/courses/introduction-to-cybersecurity'
    )
) AS seed (
  title,
  provider,
  domain,
  description,
  duration_weeks,
  certificate_available,
  course_image,
  enrollment_link
)
WHERE NOT EXISTS (SELECT 1 FROM public.courses);

-- -----------------------------------------------------------------------------
-- 6. Seed Weekly Syllabus (`course_weeks`) Matching Each Course's Duration
-- -----------------------------------------------------------------------------
INSERT INTO public.course_weeks (course_id, week_number, week_title)
SELECT c.id, w.week_number, w.week_title
FROM public.courses c
JOIN (
  VALUES
    -- Responsive Web Design (6 weeks)
    ('Responsive Web Design', 1, 'HTML5 Document Structure & Semantics'),
    ('Responsive Web Design', 2, 'CSS Fundamentals, Colors & Typography'),
    ('Responsive Web Design', 3, 'The Box Model & Accessible Forms'),
    ('Responsive Web Design', 4, 'Flexbox Layout Systems'),
    ('Responsive Web Design', 5, 'CSS Grid & Multi-Column Layouts'),
    ('Responsive Web Design', 6, 'Responsive Media Queries & Portfolio Layout'),

    -- JavaScript Algorithms and Data Structures (8 weeks)
    ('JavaScript Algorithms and Data Structures', 1, 'JavaScript Variables, Types & Control Flow'),
    ('JavaScript Algorithms and Data Structures', 2, 'Functions, Scope & Closures'),
    ('JavaScript Algorithms and Data Structures', 3, 'Arrays, Objects & ES6 Destructuring'),
    ('JavaScript Algorithms and Data Structures', 4, 'Higher-Order Array Methods & Functional Style'),
    ('JavaScript Algorithms and Data Structures', 5, 'DOM Manipulation & Event Handling'),
    ('JavaScript Algorithms and Data Structures', 6, 'Recursion & Algorithmic Problem Solving'),
    ('JavaScript Algorithms and Data Structures', 7, 'Searching, Sorting & Time Complexity'),
    ('JavaScript Algorithms and Data Structures', 8, 'Stacks, Queues & Linked Structures'),

    -- Scientific Computing with Python (6 weeks)
    ('Scientific Computing with Python', 1, 'Python Basics, Expressions & Functions'),
    ('Scientific Computing with Python', 2, 'Iteration, Strings & File Handling'),
    ('Scientific Computing with Python', 3, 'Lists, Tuples & Dictionaries'),
    ('Scientific Computing with Python', 4, 'Regular Expressions & Text Parsing'),
    ('Scientific Computing with Python', 5, 'Object-Oriented Programming in Python'),
    ('Scientific Computing with Python', 6, 'Algorithms, Exceptions & Modular Scripting'),

    -- Python for Beginners (3 weeks)
    ('Python for Beginners', 1, 'Variables, Numbers & Boolean Logic'),
    ('Python for Beginners', 2, 'Functions, Conditionals & Loops'),
    ('Python for Beginners', 3, 'Lists, Dictionaries & External Libraries'),

    -- Java Programming I (7 weeks)
    ('Java Programming I', 1, 'Java Syntax, Variables & Console Input'),
    ('Java Programming I', 2, 'Conditionals, Loops & Repetition'),
    ('Java Programming I', 3, 'Methods, Arrays & Lists'),
    ('Java Programming I', 4, 'Strings & Object-Oriented Foundations'),
    ('Java Programming I', 5, 'Constructors, Overloading & Encapsulation'),
    ('Java Programming I', 6, 'Objects Containing Lists & Testing'),
    ('Java Programming I', 7, 'Algorithms, Sorting & Program Design'),

    -- Elements of AI: Introduction to AI (6 weeks)
    ('Elements of AI: Introduction to AI', 1, 'What Is Artificial Intelligence?'),
    ('Elements of AI: Introduction to AI', 2, 'AI Problem Solving & Search'),
    ('Elements of AI: Introduction to AI', 3, 'Probability & Reasoning Under Uncertainty'),
    ('Elements of AI: Introduction to AI', 4, 'Machine Learning Foundations'),
    ('Elements of AI: Introduction to AI', 5, 'Neural Networks Overview'),
    ('Elements of AI: Introduction to AI', 6, 'Societal Implications & Ethics of AI'),

    -- Introduction to Generative AI (3 weeks)
    ('Introduction to Generative AI', 1, 'Foundations of Generative AI'),
    ('Introduction to Generative AI', 2, 'Large Language Models & Transformers'),
    ('Introduction to Generative AI', 3, 'Prompt Design & Responsible AI'),

    -- Intro to Machine Learning (4 weeks)
    ('Intro to Machine Learning', 1, 'How Machine Learning Models Work'),
    ('Intro to Machine Learning', 2, 'Basic Data Exploration & First Model'),
    ('Intro to Machine Learning', 3, 'Model Validation & Underfitting vs Overfitting'),
    ('Intro to Machine Learning', 4, 'Random Forests & Model Improvement'),

    -- Pandas & Data Manipulation (3 weeks)
    ('Pandas & Data Manipulation', 1, 'Creating, Reading & Indexing DataFrames'),
    ('Pandas & Data Manipulation', 2, 'Summary Functions, Maps & Grouping'),
    ('Pandas & Data Manipulation', 3, 'Data Types, Missing Values & Combining Data'),

    -- Data Analysis with Python (6 weeks)
    ('Data Analysis with Python', 1, 'Introduction to Data Analysis Workflows'),
    ('Data Analysis with Python', 2, 'NumPy Arrays & Vectorized Operations'),
    ('Data Analysis with Python', 3, 'Pandas Series & DataFrame Operations'),
    ('Data Analysis with Python', 4, 'Data Cleaning & Handling Missing Data'),
    ('Data Analysis with Python', 5, 'Exploratory Statistics & Aggregations'),
    ('Data Analysis with Python', 6, 'Data Visualization with Matplotlib & Seaborn'),

    -- UI/UX Design for Beginners (4 weeks)
    ('UI/UX Design for Beginners', 1, 'UX Foundations & User Research'),
    ('UI/UX Design for Beginners', 2, 'Information Architecture & User Flows'),
    ('UI/UX Design for Beginners', 3, 'Wireframing, Visual Hierarchy & Typography'),
    ('UI/UX Design for Beginners', 4, 'Prototyping, Accessibility & Usability Testing'),

    -- Introduction to Cybersecurity (5 weeks)
    ('Introduction to Cybersecurity', 1, 'The Need for Cybersecurity & Threat Actors'),
    ('Introduction to Cybersecurity', 2, 'Malware, Phishing & Social Engineering'),
    ('Introduction to Cybersecurity', 3, 'Data Protection, Encryption & Hashing'),
    ('Introduction to Cybersecurity', 4, 'Network Defense, Firewalls & Access Control'),
    ('Introduction to Cybersecurity', 5, 'Security Hygiene & Incident Response Basics')
) AS w (course_title, week_number, week_title)
ON c.title = w.course_title
ON CONFLICT (course_id, week_number) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. Seed Weekly Syllabus Topic Headings (`course_topics`)
-- -----------------------------------------------------------------------------
INSERT INTO public.course_topics (week_id, topic_title, topic_order)
SELECT cw.id, t.topic_title, t.topic_order
FROM public.course_weeks cw
JOIN public.courses c ON c.id = cw.course_id
JOIN (
  VALUES
    -- Responsive Web Design
    ('Responsive Web Design', 1, 1, 'HTML5 Boilerplate & Metadata'),
    ('Responsive Web Design', 1, 2, 'Semantic Landmarks: header, main, section, footer'),
    ('Responsive Web Design', 1, 3, 'Headings Hierarchy & Image Alt Attributes'),
    ('Responsive Web Design', 2, 1, 'CSS Selectors & Specificity Rules'),
    ('Responsive Web Design', 2, 2, 'Hex, RGB & HSL Color Systems'),
    ('Responsive Web Design', 2, 3, 'Web Typography, Line Height & Rem Units'),
    ('Responsive Web Design', 3, 1, 'Padding, Borders & Margin Collapsing'),
    ('Responsive Web Design', 3, 2, 'HTML Form Controls & Label Association'),
    ('Responsive Web Design', 3, 3, 'Accessible Focus States & Contrast'),
    ('Responsive Web Design', 4, 1, 'Flex Containers & Main/Cross Axes'),
    ('Responsive Web Design', 4, 2, 'Justify Content, Align Items & Wrapping'),
    ('Responsive Web Design', 4, 3, 'Building Responsive Navigation Bars'),
    ('Responsive Web Design', 5, 1, 'Grid Template Columns & Rows'),
    ('Responsive Web Design', 5, 2, 'Fractional Units (fr) & Auto-Fit Cards'),
    ('Responsive Web Design', 5, 3, 'Grid Areas & Nested Layouts'),
    ('Responsive Web Design', 6, 1, 'Mobile-First Breakpoint Strategy'),
    ('Responsive Web Design', 6, 2, 'Fluid Images & Clamp Typography'),
    ('Responsive Web Design', 6, 3, 'Responsive Landing Page Structure'),

    -- JavaScript Algorithms and Data Structures
    ('JavaScript Algorithms and Data Structures', 1, 1, 'let, const & Primitive Data Types'),
    ('JavaScript Algorithms and Data Structures', 1, 2, 'Operators, Conditionals & Switch Statements'),
    ('JavaScript Algorithms and Data Structures', 1, 3, 'For, While & Do-While Loops'),
    ('JavaScript Algorithms and Data Structures', 2, 1, 'Function Declarations vs Arrow Functions'),
    ('JavaScript Algorithms and Data Structures', 2, 2, 'Lexical Scope & Block Scope'),
    ('JavaScript Algorithms and Data Structures', 2, 3, 'Closures & Pure Functions'),
    ('JavaScript Algorithms and Data Structures', 3, 1, 'Array Indexing & Mutation Methods'),
    ('JavaScript Algorithms and Data Structures', 3, 2, 'Object Literals & Nested Properties'),
    ('JavaScript Algorithms and Data Structures', 3, 3, 'Destructuring & Spread/Rest Operators'),
    ('JavaScript Algorithms and Data Structures', 4, 1, 'Transforming Arrays with map()'),
    ('JavaScript Algorithms and Data Structures', 4, 2, 'Filtering Data with filter() & find()'),
    ('JavaScript Algorithms and Data Structures', 4, 3, 'Aggregating State with reduce()'),
    ('JavaScript Algorithms and Data Structures', 5, 1, 'Selecting & Updating DOM Nodes'),
    ('JavaScript Algorithms and Data Structures', 5, 2, 'Event Listeners & Delegation'),
    ('JavaScript Algorithms and Data Structures', 5, 3, 'Client-Side Form Validation Patterns'),
    ('JavaScript Algorithms and Data Structures', 6, 1, 'Base Cases & Recursive Calls'),
    ('JavaScript Algorithms and Data Structures', 6, 2, 'Breaking Down String & Array Problems'),
    ('JavaScript Algorithms and Data Structures', 6, 3, 'Call Stack Visualization'),
    ('JavaScript Algorithms and Data Structures', 7, 1, 'Linear Search vs Binary Search'),
    ('JavaScript Algorithms and Data Structures', 7, 2, 'Bubble, Insertion & Merge Sort'),
    ('JavaScript Algorithms and Data Structures', 7, 3, 'Big-O Time & Space Notation'),
    ('JavaScript Algorithms and Data Structures', 8, 1, 'Stacks (LIFO) & Use Cases'),
    ('JavaScript Algorithms and Data Structures', 8, 2, 'Queues (FIFO) & Scheduling'),
    ('JavaScript Algorithms and Data Structures', 8, 3, 'Singly Linked Lists & Hash Maps'),

    -- Scientific Computing with Python
    ('Scientific Computing with Python', 1, 1, 'Variables, Expressions & Type Conversion'),
    ('Scientific Computing with Python', 1, 2, 'Conditional Execution & Try/Except'),
    ('Scientific Computing with Python', 1, 3, 'Defining Functions & Return Values'),
    ('Scientific Computing with Python', 2, 1, 'Definite vs Indefinite Loops'),
    ('Scientific Computing with Python', 2, 2, 'String Slicing & Formatting'),
    ('Scientific Computing with Python', 2, 3, 'Reading & Writing Files with Context Managers'),
    ('Scientific Computing with Python', 3, 1, 'Lists & List Comprehensions'),
    ('Scientific Computing with Python', 3, 2, 'Dictionaries & Counting Patterns'),
    ('Scientific Computing with Python', 3, 3, 'Tuples & Sorting Key-Value Pairs'),
    ('Scientific Computing with Python', 4, 1, 'Regex Character Classes & Quantifiers'),
    ('Scientific Computing with Python', 4, 2, 'Extracting Patterns with re.findall()'),
    ('Scientific Computing with Python', 4, 3, 'Parsing Structured Log & CSV Text'),
    ('Scientific Computing with Python', 5, 1, 'Classes, Instances & __init__'),
    ('Scientific Computing with Python', 5, 2, 'Methods, Attributes & Encapsulation'),
    ('Scientific Computing with Python', 5, 3, 'Inheritance & Special Methods'),
    ('Scientific Computing with Python', 6, 1, 'Algorithmic Decomposition in Python'),
    ('Scientific Computing with Python', 6, 2, 'Working with Standard Library Modules'),
    ('Scientific Computing with Python', 6, 3, 'Writing Clean Reusable Scripts'),

    -- Python for Beginners
    ('Python for Beginners', 1, 1, 'Hello Python: Variables & Arithmetic'),
    ('Python for Beginners', 1, 2, 'Integers, Floats & Operator Precedence'),
    ('Python for Beginners', 1, 3, 'Booleans & Comparison Operators'),
    ('Python for Beginners', 2, 1, 'Defining Functions & Docstrings'),
    ('Python for Beginners', 2, 2, 'if / elif / else Branching'),
    ('Python for Beginners', 2, 3, 'For Loops, Ranges & While Loops'),
    ('Python for Beginners', 3, 1, 'List Indexing, Slicing & Methods'),
    ('Python for Beginners', 3, 2, 'Dictionaries & Key Lookup'),
    ('Python for Beginners', 3, 3, 'Importing & Using External Modules'),

    -- Java Programming I
    ('Java Programming I', 1, 1, 'Main Method & Printing Output'),
    ('Java Programming I', 1, 2, 'Scanner Input & Primitive Types'),
    ('Java Programming I', 1, 3, 'Numeric Expressions & Casting'),
    ('Java Programming I', 2, 1, 'Boolean Expressions & if/else'),
    ('Java Programming I', 2, 2, 'While Loops & Break Conditions'),
    ('Java Programming I', 2, 3, 'For Loops & Counted Repetition'),
    ('Java Programming I', 3, 1, 'Static Methods & Parameters'),
    ('Java Programming I', 3, 2, 'Fixed Arrays vs ArrayLists'),
    ('Java Programming I', 3, 3, 'Iterating Over Collections Safely'),
    ('Java Programming I', 4, 1, 'String Methods & .equals() Comparison'),
    ('Java Programming I', 4, 2, 'Splitting Strings & Parsing Data'),
    ('Java Programming I', 4, 3, 'Introduction to Classes & Objects'),
    ('Java Programming I', 5, 1, 'Constructors & Constructor Overloading'),
    ('Java Programming I', 5, 2, 'Private Fields & Getter/Setter Methods'),
    ('Java Programming I', 5, 3, 'Object References vs Primitives'),
    ('Java Programming I', 6, 1, 'Objects Containing ArrayLists'),
    ('Java Programming I', 6, 2, 'Separating UI Logic from Business Logic'),
    ('Java Programming I', 6, 3, 'Unit Testing Basics in Java'),
    ('Java Programming I', 7, 1, 'Selection Sort & Binary Search'),
    ('Java Programming I', 7, 2, 'Modular Program Structure'),
    ('Java Programming I', 7, 3, 'Debugging Common Runtime Errors'),

    -- Elements of AI: Introduction to AI
    ('Elements of AI: Introduction to AI', 1, 1, 'Defining Intelligence & Autonomy'),
    ('Elements of AI: Introduction to AI', 1, 2, 'Narrow AI vs General AI'),
    ('Elements of AI: Introduction to AI', 1, 3, 'Philosophy & History of AI'),
    ('Elements of AI: Introduction to AI', 2, 1, 'State Spaces & Transitions'),
    ('Elements of AI: Introduction to AI', 2, 2, 'Breadth-First & Depth-First Search'),
    ('Elements of AI: Introduction to AI', 2, 3, 'Minimax & Game Tree Search'),
    ('Elements of AI: Introduction to AI', 3, 1, 'Odds, Prior & Posterior Probability'),
    ('Elements of AI: Introduction to AI', 3, 2, 'Bayes Rule in Real Scenarios'),
    ('Elements of AI: Introduction to AI', 3, 3, 'Naive Bayes Classification Intuition'),
    ('Elements of AI: Introduction to AI', 4, 1, 'Supervised vs Unsupervised Learning'),
    ('Elements of AI: Introduction to AI', 4, 2, 'Nearest Neighbor Classification'),
    ('Elements of AI: Introduction to AI', 4, 3, 'Linear Regression Basics'),
    ('Elements of AI: Introduction to AI', 5, 1, 'Perceptrons & Activation Concepts'),
    ('Elements of AI: Introduction to AI', 5, 2, 'Multi-Layer Neural Networks'),
    ('Elements of AI: Introduction to AI', 5, 3, 'Deep Learning Capabilities & Limits'),
    ('Elements of AI: Introduction to AI', 6, 1, 'Algorithmic Bias & Fairness'),
    ('Elements of AI: Introduction to AI', 6, 2, 'Privacy, Transparency & Accountability'),
    ('Elements of AI: Introduction to AI', 6, 3, 'Future Impact on Work & Society'),

    -- Introduction to Generative AI
    ('Introduction to Generative AI', 1, 1, 'Generative vs Discriminative AI Models'),
    ('Introduction to Generative AI', 1, 2, 'Types of Generative Outputs (Text, Code, Images)'),
    ('Introduction to Generative AI', 1, 3, 'How Foundation Models Are Trained'),
    ('Introduction to Generative AI', 2, 1, 'Tokens, Embeddings & Context Windows'),
    ('Introduction to Generative AI', 2, 2, 'Transformer Attention Mechanism Overview'),
    ('Introduction to Generative AI', 2, 3, 'Understanding Hallucinations & Grounding'),
    ('Introduction to Generative AI', 3, 1, 'Zero-Shot & Few-Shot Prompting'),
    ('Introduction to Generative AI', 3, 2, 'Structuring Output Constraints'),
    ('Introduction to Generative AI', 3, 3, 'Responsible AI Safety Principles'),

    -- Intro to Machine Learning
    ('Intro to Machine Learning', 1, 1, 'Features (X) and Target Variables (y)'),
    ('Intro to Machine Learning', 1, 2, 'How Decision Trees Split Data'),
    ('Intro to Machine Learning', 1, 3, 'Training vs Prediction Concepts'),
    ('Intro to Machine Learning', 2, 1, 'Loading & Summarizing Tabular Data'),
    ('Intro to Machine Learning', 2, 2, 'Selecting Prediction Targets & Features'),
    ('Intro to Machine Learning', 2, 3, 'Building a DecisionTreeRegressor in scikit-learn'),
    ('Intro to Machine Learning', 3, 1, 'Train/Validation Data Splitting'),
    ('Intro to Machine Learning', 3, 2, 'Measuring Mean Absolute Error (MAE)'),
    ('Intro to Machine Learning', 3, 3, 'Recognizing Underfitting & Overfitting'),
    ('Intro to Machine Learning', 4, 1, 'Ensemble Intuition Behind Random Forests'),
    ('Intro to Machine Learning', 4, 2, 'Tuning Tree Depth & Leaf Size'),
    ('Intro to Machine Learning', 4, 3, 'Comparing Validation Performance'),

    -- Pandas & Data Manipulation
    ('Pandas & Data Manipulation', 1, 1, 'Series vs DataFrame Objects'),
    ('Pandas & Data Manipulation', 1, 2, 'Reading CSV Files with read_csv()'),
    ('Pandas & Data Manipulation', 1, 3, 'Label Selection (loc) vs Position Selection (iloc)'),
    ('Pandas & Data Manipulation', 2, 1, 'Summary Functions: describe(), mean(), value_counts()'),
    ('Pandas & Data Manipulation', 2, 2, 'Row-Wise Transformations with map() and apply()'),
    ('Pandas & Data Manipulation', 2, 3, 'Grouping & Multi-Index Sorting with groupby()'),
    ('Pandas & Data Manipulation', 3, 1, 'Inspecting & Converting Column dtypes'),
    ('Pandas & Data Manipulation', 3, 2, 'Detecting & Filling Missing Values (fillna)'),
    ('Pandas & Data Manipulation', 3, 3, 'Renaming Columns & Combining DataFrames'),

    -- Data Analysis with Python
    ('Data Analysis with Python', 1, 1, 'Data Analysis Lifecycle Overview'),
    ('Data Analysis with Python', 1, 2, 'Asking Measurable Questions from Data'),
    ('Data Analysis with Python', 1, 3, 'Reproducible Notebook Workflows'),
    ('Data Analysis with Python', 2, 1, 'Creating 1D & 2D NumPy Arrays'),
    ('Data Analysis with Python', 2, 2, 'Vectorized Arithmetic & Broadcasting'),
    ('Data Analysis with Python', 2, 3, 'Boolean Masking & Array Aggregations'),
    ('Data Analysis with Python', 3, 1, 'Indexing, Filtering & Derived Columns in Pandas'),
    ('Data Analysis with Python', 3, 2, 'Merging & Joining Relational Tables'),
    ('Data Analysis with Python', 3, 3, 'Time Series Parsing & Resampling'),
    ('Data Analysis with Python', 4, 1, 'Finding Duplicates & Inconsistent Formatting'),
    ('Data Analysis with Python', 4, 2, 'Imputation Strategies for Null Values'),
    ('Data Analysis with Python', 4, 3, 'Outlier Inspection & Range Checks'),
    ('Data Analysis with Python', 5, 1, 'Central Tendency & Dispersion Metrics'),
    ('Data Analysis with Python', 5, 2, 'Correlation & Cross-Tabulation'),
    ('Data Analysis with Python', 5, 3, 'Group-Level Comparisons'),
    ('Data Analysis with Python', 6, 1, 'Line & Bar Charts with Matplotlib'),
    ('Data Analysis with Python', 6, 2, 'Distributions & Heatmaps with Seaborn'),
    ('Data Analysis with Python', 6, 3, 'Choosing Clear Visual Encodings'),

    -- UI/UX Design for Beginners
    ('UI/UX Design for Beginners', 1, 1, 'Difference Between UI and UX Design'),
    ('UI/UX Design for Beginners', 1, 2, 'Conducting Lightweight User Interviews'),
    ('UI/UX Design for Beginners', 1, 3, 'Creating Actionable User Personas'),
    ('UI/UX Design for Beginners', 2, 1, 'Organizing Content with Information Architecture'),
    ('UI/UX Design for Beginners', 2, 2, 'Mapping End-to-End Task Flows'),
    ('UI/UX Design for Beginners', 2, 3, 'Reducing Cognitive Load in Navigation'),
    ('UI/UX Design for Beginners', 3, 1, 'Low-Fidelity vs High-Fidelity Wireframes'),
    ('UI/UX Design for Beginners', 3, 2, 'Spacing, Alignment & Visual Hierarchy'),
    ('UI/UX Design for Beginners', 3, 3, 'Color Palette & Readable Type Scales'),
    ('UI/UX Design for Beginners', 4, 1, 'Interactive Click-Through Prototypes'),
    ('UI/UX Design for Beginners', 4, 2, 'WCAG Contrast & Accessible Controls'),
    ('UI/UX Design for Beginners', 4, 3, 'Running Simple Usability Tests'),

    -- Introduction to Cybersecurity
    ('Introduction to Cybersecurity', 1, 1, 'CIA Triad: Confidentiality, Integrity, Availability'),
    ('Introduction to Cybersecurity', 1, 2, 'Common Threat Actors & Motivations'),
    ('Introduction to Cybersecurity', 1, 3, 'Attack Surfaces in Modern Applications'),
    ('Introduction to Cybersecurity', 2, 1, 'Viruses, Ransomware & Trojans'),
    ('Introduction to Cybersecurity', 2, 2, 'Phishing & Pretexting Techniques'),
    ('Introduction to Cybersecurity', 2, 3, 'Recognizing Suspicious Links & Attachments'),
    ('Introduction to Cybersecurity', 3, 1, 'Symmetric vs Asymmetric Encryption'),
    ('Introduction to Cybersecurity', 3, 2, 'Cryptographic Hashing & Integrity Checks'),
    ('Introduction to Cybersecurity', 3, 3, 'How HTTPS/TLS Secures Web Traffic'),
    ('Introduction to Cybersecurity', 4, 1, 'Firewalls, VPNs & Network Segmentation'),
    ('Introduction to Cybersecurity', 4, 2, 'Authentication & Multi-Factor Security'),
    ('Introduction to Cybersecurity', 4, 3, 'Principle of Least Privilege'),
    ('Introduction to Cybersecurity', 5, 1, 'Password Hygiene & Patch Management'),
    ('Introduction to Cybersecurity', 5, 2, 'Detecting & Reporting Security Incidents'),
    ('Introduction to Cybersecurity', 5, 3, 'Safe Data Handling Practices')
) AS t (course_title, week_number, topic_order, topic_title)
ON c.title = t.course_title AND cw.week_number = t.week_number
ON CONFLICT (week_id, topic_order) DO NOTHING;

-- =============================================================================
-- OPTIONAL CLEANUP OF LEGACY TABLES FROM EARLIER ITERATIONS (Review before running)
-- If you no longer need the legacy `public.course_notes` table from an earlier
-- iteration, you may uncomment and run the line below manually:
-- DROP TABLE IF EXISTS public.course_notes;
-- =============================================================================

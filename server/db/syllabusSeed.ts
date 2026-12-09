import type { Database } from './connection.ts';

interface RawModule {
  moduleName: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimatedMinutes: number;
  topics: string[];
}

interface TrackSpec {
  id: 'ai' | 'java' | 'web' | 'other';
  name: string;
  slug: string;
  description: string;
  defaultAllocationPct: number;
  sortOrder: number;
  modules: RawModule[];
}

export const TRACK_SPECS: TrackSpec[] = [
  {
    id: 'ai',
    name: 'AI',
    slug: 'ai',
    description: 'Python Programming, Data Science, Math for AI, ML, Deep Learning, NLP, LLMs, Generative AI, Agentic AI & AI Engineering',
    defaultAllocationPct: 30,
    sortOrder: 1,
    modules: [
      {
        moduleName: 'Python Programming',
        difficulty: 'beginner',
        estimatedMinutes: 40,
        topics: [
          'Python setup and environment', 'Variables and constants', 'Data types', 'Type conversion',
          'Operators', 'Input and output', 'Conditions', 'Loops', 'Strings', 'Lists', 'Tuples',
          'Sets', 'Dictionaries', 'Comprehensions', 'Functions', 'Arguments and parameters',
          'Return statements', 'Lambda', 'Scope', 'Recursion', 'Modules and packages',
          'Exception handling', 'Custom exceptions', 'File handling', 'CSV and JSON', 'OOP',
          'Classes and objects', 'Constructors', 'Inheritance', 'Polymorphism', 'Encapsulation',
          'Abstraction', 'Iterators', 'Generators', 'Decorators', 'Context managers',
          'Virtual environments', 'pip', 'Debugging', 'Logging', 'Async basics', 'APIs and HTTP',
        ],
      },
      {
        moduleName: 'Data Science',
        difficulty: 'beginner',
        estimatedMinutes: 50,
        topics: [
          'NumPy', 'Pandas', 'Matplotlib', 'Seaborn', 'Data collection', 'Cleaning',
          'Missing values', 'Transformation', 'EDA', 'Visualization', 'Jupyter Notebook',
        ],
      },
      {
        moduleName: 'Mathematics for AI · Linear Algebra',
        difficulty: 'intermediate',
        estimatedMinutes: 45,
        topics: [
          'Scalars', 'Vectors', 'Matrices', 'Matrix operations', 'Matrix multiplication',
          'Dot product', 'Transpose', 'Eigenvalues and eigenvectors', 'SVD basics',
        ],
      },
      {
        moduleName: 'Mathematics for AI · Probability and Statistics',
        difficulty: 'intermediate',
        estimatedMinutes: 45,
        topics: [
          'Mean, median, mode', 'Variance', 'Standard deviation', 'Probability',
          'Conditional probability', 'Bayes theorem', 'Random variables', 'Distributions',
          'Normal distribution', 'Correlation', 'Covariance', 'Sampling',
        ],
      },
      {
        moduleName: 'Mathematics for AI · Calculus',
        difficulty: 'intermediate',
        estimatedMinutes: 45,
        topics: [
          'Functions', 'Limits', 'Derivatives', 'Partial derivatives', 'Gradients',
          'Chain rule', 'Gradient descent', 'Loss functions',
        ],
      },
      {
        moduleName: 'Machine Learning',
        difficulty: 'intermediate',
        estimatedMinutes: 55,
        topics: [
          'ML fundamentals', 'Supervised learning', 'Unsupervised learning',
          'Reinforcement learning basics', 'Regression', 'Classification', 'Linear regression',
          'Logistic regression', 'Decision trees', 'Random forests', 'SVM', 'KNN', 'Naive Bayes',
          'Clustering', 'K-Means', 'PCA', 'Preprocessing', 'Feature engineering',
          'Model evaluation', 'Confusion matrix', 'Precision', 'Recall', 'F1 score',
          'Overfitting and underfitting', 'Cross-validation', 'Hyperparameter tuning',
          'Scikit-learn', 'End-to-end projects',
        ],
      },
      {
        moduleName: 'Deep Learning',
        difficulty: 'intermediate',
        estimatedMinutes: 60,
        topics: [
          'Neural networks', 'Neurons and layers', 'Activation functions', 'Forward propagation',
          'Backpropagation', 'Loss functions', 'Optimizers', 'Gradient descent', 'Regularization',
          'Dropout', 'Batch normalization', 'TensorFlow or PyTorch', 'CNN', 'RNN', 'LSTM', 'GRU',
          'Transfer learning', 'Projects',
        ],
      },
      {
        moduleName: 'NLP',
        difficulty: 'intermediate',
        estimatedMinutes: 50,
        topics: [
          'Text preprocessing', 'Tokenization', 'Stop words', 'Stemming', 'Lemmatization',
          'Bag of Words', 'TF-IDF', 'Word embeddings', 'Word2Vec', 'GloVe concepts',
          'Sequence models', 'Attention', 'Transformers', 'Encoders and decoders',
          'Positional encoding', 'Text classification', 'Sentiment analysis', 'NER',
          'Summarization', 'Question answering',
        ],
      },
      {
        moduleName: 'LLMs',
        difficulty: 'advanced',
        estimatedMinutes: 55,
        topics: [
          'LLM fundamentals', 'Transformer architecture', 'Tokens', 'Tokenization', 'Embeddings',
          'Attention', 'Pretraining', 'Fine-tuning', 'Instruction tuning', 'Context windows',
          'Temperature and sampling', 'Prompt engineering', 'Structured output',
          'Function calling', 'Tool calling', 'LLM APIs', 'Open-source models', 'Evaluation',
          'Hallucinations', 'Safety and guardrails',
        ],
      },
      {
        moduleName: 'Generative AI',
        difficulty: 'advanced',
        estimatedMinutes: 60,
        topics: [
          'Generative AI foundations', 'Prompt engineering', 'Few-shot and zero-shot prompting',
          'RAG', 'Embeddings', 'Vector databases', 'Semantic search', 'Chunking', 'Reranking',
          'RAG evaluation', 'LangChain', 'LlamaIndex', 'Hugging Face', 'Model APIs',
          'Multimodal AI', 'Image generation', 'Audio AI', 'Video AI concepts', 'Document AI',
          'Chatbots', 'Fine-tuning', 'AI application development', 'Deployment',
        ],
      },
      {
        moduleName: 'Agentic AI',
        difficulty: 'advanced',
        estimatedMinutes: 60,
        topics: [
          'Agent fundamentals', 'Agents versus chatbots', 'Agent architecture', 'Reasoning',
          'Planning', 'Tool calling', 'Memory', 'Agent workflows', 'Multi-agent systems',
          'Planning and execution', 'Reflection', 'Human-in-the-loop', 'LangGraph',
          'MCP concepts', 'Agent orchestration', 'Safety', 'Guardrails', 'Observability',
          'Testing', 'Autonomous workflows', 'Projects',
        ],
      },
      {
        moduleName: 'AI Engineering',
        difficulty: 'advanced',
        estimatedMinutes: 60,
        topics: [
          'FastAPI', 'Backend development', 'API integration', 'Model serving', 'Docker',
          'Cloud deployment', 'Environment variables', 'Logging', 'Monitoring',
          'Evaluation pipelines', 'Testing', 'Cost and latency optimization', 'Model versioning',
          'CI/CD', 'Production AI projects',
        ],
      },
    ],
  },
  {
    id: 'java',
    name: 'JAVA',
    slug: 'java',
    description: 'Java Fundamentals, Object-Oriented Programming, Advanced Java, Complete DSA & Placement Practice',
    defaultAllocationPct: 40,
    sortOrder: 2,
    modules: [
      {
        moduleName: 'Java Fundamentals',
        difficulty: 'beginner',
        estimatedMinutes: 40,
        topics: [
          'JDK, JRE and JVM', 'Setup', 'Variables', 'Data types', 'Operators', 'Input/output',
          'Conditions', 'Loops', 'Methods', 'Arrays', 'Strings', 'StringBuilder',
          'Multidimensional arrays',
        ],
      },
      {
        moduleName: 'OOP',
        difficulty: 'beginner',
        estimatedMinutes: 45,
        topics: [
          'Classes and objects', 'Constructors', 'this', 'static', 'Encapsulation',
          'Inheritance', 'Polymorphism', 'Overloading', 'Overriding', 'Abstraction',
          'Abstract classes', 'Interfaces', 'Access modifiers', 'Packages', 'final',
          'Inner classes', 'Exception handling',
        ],
      },
      {
        moduleName: 'Advanced Java',
        difficulty: 'intermediate',
        estimatedMinutes: 50,
        topics: [
          'Collections', 'ArrayList', 'LinkedList', 'Stack', 'Queue', 'HashMap', 'HashSet',
          'TreeMap', 'TreeSet', 'Generics', 'Iterators', 'Comparable and Comparator',
          'Lambda expressions', 'Streams', 'Functional interfaces', 'File handling',
          'Serialization basics', 'Multithreading', 'Synchronization', 'Executors', 'JDBC',
          'Unit testing', 'Maven/Gradle basics',
        ],
      },
      {
        moduleName: 'DSA',
        difficulty: 'intermediate',
        estimatedMinutes: 60,
        topics: [
          'Complexity analysis', 'Arrays', 'Strings', 'Searching', 'Binary search', 'Sorting',
          'Two pointers', 'Sliding window', 'Prefix sums', 'Hashing', 'Linked lists', 'Stacks',
          'Queues', 'Deques', 'Monotonic stack and queue', 'Recursion', 'Backtracking', 'Trees',
          'Binary search trees', 'Tree traversals', 'Heaps', 'Priority queues', 'Tries',
          'Segment tree basics', 'Fenwick tree basics', 'Graphs', 'BFS', 'DFS',
          'Cycle detection', 'Topological sort', 'Dijkstra', 'Bellman-Ford concepts',
          'Minimum spanning trees', 'Prim', 'Kruskal', 'DSU', 'Greedy', 'Dynamic programming',
          'Memoization', 'Tabulation', 'Bit manipulation', 'Divide and conquer',
        ],
      },
      {
        moduleName: 'Placement Practice',
        difficulty: 'advanced',
        estimatedMinutes: 60,
        topics: [
          'Topic-wise problem sets', 'Easy/medium/hard difficulty', 'Daily coding challenges',
          'Timed tests', 'Company-style questions', 'Mock interviews', 'Revision scheduling',
        ],
      },
    ],
  },
  {
    id: 'web',
    name: 'Web Development',
    slug: 'web',
    description: 'HTML, CSS, Modern JavaScript, React, Tailwind Styling, Node/Express Backend, Databases, Full Stack & Testing/Deployment',
    defaultAllocationPct: 20,
    sortOrder: 3,
    modules: [
      {
        moduleName: 'HTML',
        difficulty: 'beginner',
        estimatedMinutes: 35,
        topics: [
          'Fundamentals', 'Structure', 'Semantic HTML', 'Forms', 'Tables', 'Media',
          'Accessibility',
        ],
      },
      {
        moduleName: 'CSS',
        difficulty: 'beginner',
        estimatedMinutes: 40,
        topics: [
          'Selectors', 'Box model', 'Typography', 'Display', 'Positioning', 'Flexbox', 'Grid',
          'Responsive design', 'Media queries', 'Transitions', 'Animations', 'CSS variables',
        ],
      },
      {
        moduleName: 'JavaScript',
        difficulty: 'beginner',
        estimatedMinutes: 45,
        topics: [
          'Variables', 'Data types', 'Operators', 'Conditions', 'Loops', 'Functions', 'Arrays',
          'Objects', 'Scope', 'DOM', 'Events', 'ES6+', 'Destructuring', 'Spread/rest',
          'Promises', 'Async/await', 'Fetch', 'Error handling', 'Local storage', 'Modules',
        ],
      },
      {
        moduleName: 'React',
        difficulty: 'intermediate',
        estimatedMinutes: 50,
        topics: [
          'Components', 'JSX', 'Props', 'State', 'Hooks', 'useState', 'useEffect', 'Context',
          'Routing', 'Forms', 'API integration', 'Component architecture', 'Performance',
        ],
      },
      {
        moduleName: 'Styling',
        difficulty: 'intermediate',
        estimatedMinutes: 40,
        topics: ['Tailwind CSS', 'Component libraries', 'Responsive UI'],
      },
      {
        moduleName: 'Backend',
        difficulty: 'intermediate',
        estimatedMinutes: 50,
        topics: [
          'Node.js', 'npm', 'Express', 'REST APIs', 'HTTP', 'Middleware', 'Routing',
          'Authentication', 'Authorization', 'JWT', 'Password hashing', 'Validation',
          'Error handling', 'File uploads', 'API security',
        ],
      },
      {
        moduleName: 'Databases',
        difficulty: 'intermediate',
        estimatedMinutes: 50,
        topics: [
          'SQL', 'PostgreSQL', 'MySQL concepts', 'Schema design', 'Relationships', 'Keys',
          'Joins', 'Indexing', 'Transactions', 'Query optimization', 'ORM', 'Supabase',
        ],
      },
      {
        moduleName: 'Full Stack',
        difficulty: 'advanced',
        estimatedMinutes: 60,
        topics: [
          'Frontend/backend integration', 'Authentication', 'Database integration', 'CRUD',
          'Storage', 'Real-time features', 'Security', 'Deployment', 'Environment configuration',
        ],
      },
      {
        moduleName: 'Testing & Deployment',
        difficulty: 'advanced',
        estimatedMinutes: 50,
        topics: [
          'Unit testing', 'Integration testing', 'End-to-end testing', 'Debugging',
          'Git/GitHub', 'Vercel', 'Netlify', 'Backend deployment', 'Domain/hosting',
          'CI/CD', 'Performance',
        ],
      },
    ],
  },
  {
    id: 'other',
    name: 'OTHER',
    slug: 'other',
    description: 'Core Computer Science: OOP, DBMS, SQL, OS, CN, Software Engineering, Dev Tools, Cloud/DevOps, System Design & Technical Placement Prep',
    defaultAllocationPct: 10,
    sortOrder: 4,
    modules: [
      {
        moduleName: 'OOP',
        difficulty: 'beginner',
        estimatedMinutes: 40,
        topics: [
          'Classes', 'Objects', 'Encapsulation', 'Inheritance', 'Polymorphism', 'Abstraction',
          'SOLID principles',
        ],
      },
      {
        moduleName: 'DBMS',
        difficulty: 'intermediate',
        estimatedMinutes: 45,
        topics: [
          'Database concepts', 'Architecture', 'Relational model', 'ER diagrams',
          'Normalization', 'Keys', 'Constraints', 'Transactions', 'ACID', 'Concurrency',
          'Indexing', 'Query processing',
        ],
      },
      {
        moduleName: 'SQL',
        difficulty: 'intermediate',
        estimatedMinutes: 45,
        topics: [
          'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'WHERE', 'ORDER BY', 'GROUP BY', 'HAVING',
          'Aggregate functions', 'Joins', 'Subqueries', 'CTEs', 'Window functions', 'Views',
          'Indexes', 'SQL practice',
        ],
      },
      {
        moduleName: 'Operating Systems',
        difficulty: 'intermediate',
        estimatedMinutes: 50,
        topics: [
          'Processes', 'Threads', 'Scheduling', 'Synchronization', 'Semaphores', 'Deadlocks',
          'Memory management', 'Virtual memory', 'Paging', 'Segmentation', 'File systems',
        ],
      },
      {
        moduleName: 'Computer Networks',
        difficulty: 'intermediate',
        estimatedMinutes: 45,
        topics: [
          'OSI', 'TCP/IP', 'IP addressing', 'Subnetting basics', 'TCP/UDP', 'HTTP/HTTPS',
          'DNS', 'DHCP', 'Routing', 'Switching', 'Security basics',
        ],
      },
      {
        moduleName: 'Software Engineering',
        difficulty: 'beginner',
        estimatedMinutes: 40,
        topics: [
          'SDLC', 'Agile', 'Scrum', 'Requirements', 'Testing', 'Debugging',
          'Design principles', 'Design patterns', 'Documentation', 'Code quality',
        ],
      },
      {
        moduleName: 'Developer Tools',
        difficulty: 'beginner',
        estimatedMinutes: 40,
        topics: [
          'Git', 'GitHub', 'Branches', 'Pull requests', 'Merge conflicts', 'Linux',
          'Terminal', 'Bash', 'Permissions', 'SSH', 'IDEs',
        ],
      },
      {
        moduleName: 'Cloud and DevOps',
        difficulty: 'advanced',
        estimatedMinutes: 50,
        topics: [
          'Cloud fundamentals', 'IaaS/PaaS/SaaS', 'AWS', 'EC2', 'S3', 'Lambda', 'IAM',
          'Docker', 'Containers', 'CI/CD', 'Deployment', 'Monitoring', 'Logging',
        ],
      },
      {
        moduleName: 'System Design',
        difficulty: 'advanced',
        estimatedMinutes: 55,
        topics: [
          'Client-server', 'Monoliths', 'Microservices', 'Load balancing', 'Caching',
          'Database scaling', 'Horizontal/vertical scaling', 'APIs', 'Message queues',
          'Availability', 'Reliability', 'Scalability',
        ],
      },
      {
        moduleName: 'Placement Preparation',
        difficulty: 'advanced',
        estimatedMinutes: 50,
        topics: [
          'Technical interview preparation', 'Java interviews', 'DSA revision',
          'OOP/DBMS/OS/CN questions', 'Project explanations', 'Resume project tracker',
          'GitHub portfolio', 'Mock technical interviews', 'Technical communication',
        ],
      },
    ],
  },
];

export const DEFAULT_PROJECTS: Array<{
  trackId: 'ai' | 'web';
  title: string;
  description: string;
  techStack: string[];
}> = [
  // AI Project Tracker (Section 5)
  { trackId: 'ai', title: 'Python mini projects', description: 'CLI utilities, automation scripts, and file/API parsers using clean Python.', techStack: ['Python', 'JSON', 'REST'] },
  { trackId: 'ai', title: 'Data analysis', description: 'Exploratory Data Analysis & visual storytelling on a real-world tabular dataset.', techStack: ['NumPy', 'Pandas', 'Matplotlib', 'Seaborn'] },
  { trackId: 'ai', title: 'ML prediction', description: 'End-to-end supervised machine learning pipeline with feature engineering and evaluation.', techStack: ['Python', 'Scikit-learn', 'Pandas'] },
  { trackId: 'ai', title: 'Deep learning', description: 'Train and evaluate a neural network / CNN / RNN model with PyTorch or TensorFlow.', techStack: ['PyTorch', 'NumPy'] },
  { trackId: 'ai', title: 'NLP', description: 'Text classification or sentiment/NER pipeline using embeddings and transformers.', techStack: ['Transformers', 'Hugging Face', 'Python'] },
  { trackId: 'ai', title: 'LLM chatbot', description: 'Context-aware conversational assistant with structured outputs and tool calling.', techStack: ['LLM APIs', 'FastAPI', 'TypeScript'] },
  { trackId: 'ai', title: 'RAG assistant', description: 'Document Q&A assistant with chunking, vector embeddings, reranking, and citations.', techStack: ['Embeddings', 'Vector DB', 'RAG', 'Python'] },
  { trackId: 'ai', title: 'AI-powered web app', description: 'Full-stack web application integrating AI inference, streaming, and auth.', techStack: ['React', 'FastAPI', 'PostgreSQL'] },
  { trackId: 'ai', title: 'Agentic AI assistant', description: 'Multi-step reasoning and tool-using agent workflow with memory and guardrails.', techStack: ['LangGraph', 'MCP', 'Python'] },
  { trackId: 'ai', title: 'Final production AI project', description: 'Containerized, monitored, evaluated AI system deployed to production with CI/CD.', techStack: ['Docker', 'FastAPI', 'CI/CD', 'Monitoring'] },

  // Web Development Projects (Section 7)
  { trackId: 'web', title: 'Portfolio', description: 'Accessible, responsive developer portfolio showcasing projects and technical writing.', techStack: ['HTML', 'CSS', 'JavaScript'] },
  { trackId: 'web', title: 'Landing page', description: 'High-performance responsive product landing page with clean typography and CSS Grid.', techStack: ['HTML', 'CSS', 'Tailwind CSS'] },
  { trackId: 'web', title: 'Task management app', description: 'Interactive task manager with filtering, local/API state, and accessible dialogs.', techStack: ['React', 'TypeScript', 'Tailwind CSS'] },
  { trackId: 'web', title: 'Authentication system', description: 'Secure JWT/session auth with password hashing, validation, and protected routes.', techStack: ['Node.js', 'Express', 'PostgreSQL', 'JWT'] },
  { trackId: 'web', title: 'Full-stack CRUD app', description: 'End-to-end RESTful application with relational DB schema, migrations, and React UI.', techStack: ['React', 'Express', 'PostgreSQL'] },
  { trackId: 'web', title: 'AI-powered web app', description: 'Web interface backed by server-side AI endpoints, rate limiting, and persistent history.', techStack: ['React', 'Node.js', 'AI API'] },
  { trackId: 'web', title: 'Final full-stack project', description: 'Production-deployed full-stack capstone with tests, CI/CD, and cloud hosting.', techStack: ['React', 'Node.js', 'PostgreSQL', 'Docker'] },
];

export const DEFAULT_HABITS = [
  { name: 'Wake up on time', category: 'discipline' },
  { name: 'Study according to plan', category: 'learning' },
  { name: 'Coding practice', category: 'coding' },
  { name: 'Revision', category: 'learning' },
  { name: 'Exercise', category: 'health' },
  { name: 'Drink water', category: 'health' },
  { name: 'Avoid distractions', category: 'focus' },
  { name: 'Sleep on time', category: 'health' },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function seedTracksAndSyllabus(db: Database): Promise<void> {
  const tracks = TRACK_SPECS.map((track) => [
    track.id,
    track.name,
    track.slug,
    track.description,
    track.defaultAllocationPct,
    track.sortOrder,
  ]);
  const topics: Array<Array<string | number>> = [];
  let globalOrder = 1;

  for (const track of TRACK_SPECS) {
    let previousTopicId: string | null = null;
    for (const [moduleIndex, module] of track.modules.entries()) {
      for (const [topicIndex, topicName] of module.topics.entries()) {
        const id = `${track.id}-${slugify(module.moduleName)}-${topicIndex + 1}-${slugify(topicName)}`;
        const objectives = [
          `Understand core concepts and mental models behind ${topicName}`,
          `Implement practical ${track.name} examples applying ${topicName}`,
          `Identify common pitfalls and interview patterns for ${topicName}`,
        ];
        const subtopics = [
          `${topicName} fundamentals & syntax`,
          'Hands-on implementation patterns',
          'Edge cases & real-world usage',
        ];
        const resources = [
          {
            title: `${topicName} — Official / Curated Search`,
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${track.name} ${topicName} tutorial`)}`,
            type: 'search_link',
          },
          {
            title: `${topicName} Documentation Search`,
            url: `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(topicName)}`,
            type: 'docs_search',
          },
        ];
        const exercises = [
          `Write a clean summary note on ${topicName} in your own words`,
          `Solve 2-3 focused exercises or build a small snippet using ${topicName}`,
        ];
        const projects =
          module.moduleName.toLowerCase().includes('project') || topicName.toLowerCase().includes('project')
            ? [`Build and document: ${topicName}`]
            : [];

        topics.push([
          id,
          track.id,
          module.moduleName,
          moduleIndex + 1,
          topicName,
          `Master ${topicName} in ${module.moduleName} (${track.name} track).`,
          JSON.stringify(previousTopicId ? [previousTopicId] : []),
          JSON.stringify(objectives),
          JSON.stringify(subtopics),
          JSON.stringify(resources),
          JSON.stringify(exercises),
          JSON.stringify(projects),
          module.estimatedMinutes,
          module.difficulty,
          globalOrder++,
        ]);
        previousTopicId = id;
      }
    }
  }

  const tuple = (columnCount: number) => `(${Array(columnCount).fill('?').join(', ')})`;
  const trackValues = tracks.map(() => tuple(6)).join(', ');
  const topicValues = topics.map(() => tuple(15)).join(', ');

  await db.transaction(async (transaction) => {
    await transaction.prepare(`
      INSERT INTO learning_tracks (id, name, slug, description, default_allocation_pct, sort_order)
      VALUES ${trackValues}
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        default_allocation_pct = excluded.default_allocation_pct,
        sort_order = excluded.sort_order
    `).run(...tracks.flat());

    await transaction.prepare(`
      INSERT INTO syllabus_topics (
        id, track_id, module_name, module_order, name, description,
        prerequisites, learning_objectives, subtopics, resources, exercises, projects,
        estimated_minutes, difficulty, sort_order
      ) VALUES ${topicValues}
      ON CONFLICT(id) DO UPDATE SET
        module_name = excluded.module_name,
        module_order = excluded.module_order,
        name = excluded.name,
        description = excluded.description,
        prerequisites = excluded.prerequisites,
        learning_objectives = excluded.learning_objectives,
        subtopics = excluded.subtopics,
        resources = excluded.resources,
        exercises = excluded.exercises,
        projects = excluded.projects,
        estimated_minutes = excluded.estimated_minutes,
        difficulty = excluded.difficulty,
        sort_order = excluded.sort_order
    `).run(...topics.flat());
  });
}

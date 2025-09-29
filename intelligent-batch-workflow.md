# Intelligent Batch Processing Workflow

```mermaid
flowchart TD
    A[Start Translation] --> B[Parse Markdown Sections]
    B --> C[Create Intelligent Batches]
    C --> D{Batch Size Check}
    D -->|Small Sections| E[Group Small Sections Together]
    D -->|Large Sections| F[Keep Individual Sections]
    E --> G[Check Content Length Limit]
    F --> G
    G --> H{Exceeds Max Length?}
    H -->|Yes| I[Split Batch]
    H -->|No| J[Keep Current Batch]
    I --> K[Create New Batch]
    J --> L[Add to Batch List]
    K --> L
    L --> M{More Sections?}
    M -->|Yes| C
    M -->|No| N[Process Batches Sequentially]
    N --> O[Check Cache for Batch]
    O --> P{Cache Hit?}
    P -->|Yes| Q[Use Cached Translation]
    P -->|No| R[Call Translation API]
    R --> S{API Success?}
    S -->|No| T[Retry with Exponential Backoff]
    T --> U{Max Retries Reached?}
    U -->|No| R
    U -->|Yes| V[Fallback to Individual Translation]
    S -->|Yes| W[Cache Translation Result]
    Q --> X[Split Translated Content]
    W --> X
    V --> X
    X --> Y[Reconstruct Sections]
    Y --> Z{More Batches?}
    Z -->|Yes| N
    Z -->|No| AA[Return Translated Sections]
    AA --> BB[End]
```

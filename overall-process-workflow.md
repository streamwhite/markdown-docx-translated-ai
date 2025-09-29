# Overall Translation Process Workflow

## Markdown Translation Workflow

```mermaid
flowchart TD
    A[Start CLI Command] --> B[Load Environment Variables]
    B --> C[Parse Command Arguments]
    C --> D[Validate API Key]
    D --> E{API Key Valid?}
    E -->|No| F[Show Error & Exit]
    E -->|Yes| G[Scan Input Folder]
    G --> H[Find Markdown Files]
    H --> I{Files Found?}
    I -->|No| J[Show No Files Error & Exit]
    I -->|Yes| K[Display Found Files]
    K --> L[Parse Target Languages]
    L --> M{Multiple Languages?}
    M -->|Yes| N[Read Language File]
    M -->|No| O[Validate Single Language]
    N --> P[Process Each Language]
    O --> P
    P --> Q[Create Language Folder Structure]
    Q --> R[Start File Translation Process]
    R --> S[Initialize Progress Bar]
    S --> T[Process Files Concurrently]
    T --> U[Read Markdown File]
    U --> V[Parse Markdown Sections]
    V --> W[Check Translation Cache]
    W --> X{Cache Hit?}
    X -->|Yes| Y[Use Cached Translation]
    X -->|No| Z[Create Intelligent Batches]
    Z --> AA[Process Batches with Progress]
    AA --> AB[Call Translation API]
    AB --> AC{API Success?}
    AC -->|No| AD[Retry with Backoff]
    AD --> AE{Max Retries?}
    AE -->|No| AB
    AE -->|Yes| AF[Fallback to Individual Translation]
    AC -->|Yes| AG[Cache Translation Result]
    Y --> AH[Merge Translated Sections]
    AG --> AH
    AF --> AH
    AH --> AI[Write Translated File]
    AI --> AJ[Update Progress Bar]
    AJ --> AK{More Files?}
    AK -->|Yes| T
    AK -->|No| AL[Stop Progress Bar]
    AL --> AM[Display Translation Summary]
    AM --> AN{More Languages?}
    AN -->|Yes| P
    AN -->|No| AO[Show Completion Message]
    AO --> AP[End]
```

## .docx Translation Workflow

```mermaid
flowchart TD
    A[Start .docx CLI Command] --> B[Load Environment Variables]
    B --> C[Parse .docx Command Arguments]
    C --> D[Validate API Key]
    D --> E{API Key Valid?}
    E -->|No| F[Show Error & Exit]
    E -->|Yes| G[Scan Input Folder]
    G --> H[Find .docx & .md Files]
    H --> I{Files Found?}
    I -->|No| J[Show No Files Error & Exit]
    I -->|Yes| K[Display Found Files]
    K --> L[Parse Target Languages]
    L --> M{Multiple Languages?}
    M -->|Yes| N[Read Language File]
    M -->|No| O[Validate Single Language]
    N --> P[Process Each Language]
    O --> P
    P --> Q[Create Language Folder Structure]
    Q --> R[Start .docx Translation Process]
    R --> S[Initialize Progress Bar]
    S --> T[Process Files Concurrently]
    T --> U{File Type?}
    U -->|.docx| V[Read .docx File]
    U -->|.md| W[Read Markdown File]
    V --> X[Convert .docx to HTML]
    X --> Y[Convert HTML to Markdown]
    Y --> Z[Extract Images as Base64]
    Z --> AA[Parse Markdown Sections]
    W --> AA
    AA --> BB[Check Translation Cache]
    BB --> CC{Cache Hit?}
    CC -->|Yes| DD[Use Cached Translation]
    CC -->|No| EE[Create Intelligent Batches]
    EE --> FF[Exclude Images from AI Content]
    FF --> GG[Replace Images with Placeholders]
    GG --> HH[Process Batches with Progress]
    HH --> II[Call Translation API]
    II --> JJ{API Success?}
    JJ -->|No| KK[Retry with Backoff]
    KK --> LL{Max Retries?}
    LL -->|No| II
    LL -->|Yes| MM[Fallback to Individual Translation]
    JJ -->|Yes| NN[Restore Images from Placeholders]
    NN --> OO[Cache Translation Result]
    DD --> PP[Merge Translated Sections]
    OO --> PP
    MM --> PP
    PP --> QQ{Original File Type?}
    QQ -->|.docx| RR[Convert Markdown to .docx]
    QQ -->|.md| SS[Write Translated .md File]
    RR --> TT[Embed Images in .docx]
    TT --> UU[Write Translated .docx File]
    SS --> VV[Update Progress Bar]
    UU --> VV
    VV --> WW{More Files?}
    WW -->|Yes| T
    WW -->|No| XX[Stop Progress Bar]
    XX --> YY[Display Translation Summary]
    YY --> ZZ{More Languages?}
    ZZ -->|Yes| P
    ZZ -->|No| AAA[Show Completion Message]
    AAA --> BBB[End]
```

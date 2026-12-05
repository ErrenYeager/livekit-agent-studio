# Backlog / Future Improvements

## RAG Pipeline (`backend/app/services/rag.py`)
- [ ] **JSON-aware chunking:** When uploading `.json` knowledge files (e.g. structured FAQ/intent arrays), parse the JSON and convert each item into a clean semantic text chunk (using fields like `title`, `category`, `questions`, `text`, `spoken_answer`) instead of raw 1200-char text slicing, so objects are never split mid-record and JSON syntax doesn't dilute embeddings.

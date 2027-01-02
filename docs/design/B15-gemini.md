# B15 | Gemini and cross-provider checks

**Acceptance** — Exercise Gemini authentication, content, a single function call, usage, safety rejection, throttling and cancellation. Check chat completions, LM Studio, llama.cpp, vLLM, Ollama, Anthropic and Gemini with supported and unsupported tools and images. Never change provider, scope or endpoint during fallback.

**Design** — Use a strict model identifier as a single segment of the streaming Gemini route. Bind credentials to the validated profile. Inspect prompt and candidate safety signals before accepting a final result. Normalize usage after the last frame. Expose one provider selector and use the existing tool-or-JSON decision. For text-only models, hand over only approved observation text. Invalid capabilities fail before credential access.

**Tests** — Local HTTP fixtures exercise the seven profiles, approved targets and denial paths. Test a cross-origin substitution attempt, a late safety refusal, invalid model paths, token counts, private errors, rate limits, images, JSON and abort at the socket. Revert through a reviewed PR. No live cloud credentials are needed.

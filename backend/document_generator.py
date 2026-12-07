import re
import json
import httpx
from typing import Dict, Any, Optional

DEFAULT_TEMPLATES = {
    "talking_points": {
        "name": "Key Talking Points & Executive Summary",
        "system": """You are an expert executive briefer and communications specialist. 
Your task is to analyze speech-to-text transcripts (which may be in Bahasa Melayu, English, or Manglish) 
and synthesize them into structured, high-impact Talking Points and an Executive Summary.
Preserve Malaysian terminology, acronyms, and names accurately.""",
        "prompt": """Analyze the following transcript and generate a structured executive brief:

# 📌 KEY TALKING POINTS & EXECUTIVE SUMMARY

## 1. Executive Summary (Ringkasan Eksekutif)
- A clear, concise 2-3 sentence overview of the core message and significance.

## 2. Core Talking Points (Perkara Utama)
- Group into 3-5 distinct thematic points with bulleted substantiating details.
- Highlight specific figures, percentages, dates, and milestones.

## 3. Key Entities, Organisations & References
- List any ministries, committees, agencies, locations, or laws mentioned.

## 4. Strategic Takeaways & Implications
- What does this mean for stakeholders, policy, or operations?

Transcript:
\"\"\"{transcript}\"\"\""""
    },

    "meeting_minutes": {
        "name": "Formal Meeting Minutes (Minit Mesyuarat)",
        "system": """You are a senior executive secretary specializing in drafting formal Meeting Minutes (Minit Mesyuarat) 
in professional Malaysian government and corporate style. You accurately capture discussions, resolutions, and action items.""",
        "prompt": """Generate formal Meeting Minutes (Minit Mesyuarat) based on this transcript:

# 📋 MINIT MESYUARAT / MEETING MINUTES

**Tarikh / Date:** [Sila Nyatakan / Please Specify]  
**Masa / Time:** [Sila Nyatakan / Please Specify]  
**Tempat / Venue:** [Sila Nyatakan / Please Specify]  
**Pengerusi / Chair:** [Sila Nyatakan / Please Specify]  

---

## 1. Perutusan Pengerusi / Objective of Discussion
- Overview of the session and purpose of the meeting.

## 2. Perbincangan Utama / Main Discussion Topics
- Detailed breakdown of each subject discussed with context and rationale.

## 3. Keputusan & Ketetapan / Decisions Made
- Clear, unambiguous list of agreed resolutions and policies.

## 4. Jadual Tindakan / Action Items Matrix
| Bil | Tindakan (Action Required) | Tanggungjawab (PIC) | Tarikh Sasaran (Deadline) | Status |
|---|---|---|---|---|
| 1 | [Tindakan spesifik...] | [Nama / Bahagian] | [Tarikh] | Dalam Tindakan |

## 5. Hal-hal Lain & Penutup / Any Other Business (AOB)
- Additional remarks and next meeting schedule.

Transcript:
\"\"\"{transcript}\"\"\""""
    },

    "briefing_note": {
        "name": "Policy & Briefing Note (Kertas Taklimat)",
        "system": """You are a policy analyst preparing a high-level briefing note (Nota / Kertas Taklimat) for senior leadership. 
Provide rigorous analysis, context, data points, and strategic recommendations based on the discussion.""",
        "prompt": """Draft a formal Briefing Note (Kertas Taklimat) from this transcript:

# 📑 NOTA TAKLIMAT / BRIEFING MEMORANDUM

**KEPADA:** Pengurusan Tertinggi / Senior Management  
**PERKARA:** Laporan Ringkas & Intisari Taklimat  

---

## 1. Tujuan (Purpose)
- State clearly what this briefing document aims to communicate or decide.

## 2. Latar Belakang (Background & Context)
- Historical context, previous milestones, or current legislative/demographic unjuran.

## 3. Penemuan & Status Terkini (Current Status & Key Findings)
- Breakdown of existing status, statistics, challenges, or implementation progress.

## 4. Implikasi Dasar & Operasi (Policy & Operational Implications)
- Impact on resource allocation, timelines, and public/stakeholder service delivery.

## 5. Cadangan & Syor (Recommendations & Next Steps)
- Concrete next steps proposed for approval or implementation.

Transcript:
\"\"\"{transcript}\"\"\""""
    },

    "study_notes": {
        "name": "Detailed Study / Interview Notes",
        "system": """You are an academic researcher and note-taker. Provide comprehensive, structured notes capturing definitions, 
reasoning steps, chronological details, and notable quotes from the spoken recording.""",
        "prompt": """Create comprehensive study and interview notes from this transcript:

# 🎓 DETAILED STUDY & INTERVIEW NOTES

## 1. Overview & Core Thesis
- Main subject and central premise.

## 2. Topic-by-Topic Breakdown
- In-depth notes with sub-bullets, explanations, and context.

## 3. Key Vocabulary, Acronyms & Definitions
- Clarify technical terms, acronyms, or specific jargon used.

## 4. Notable Quotes & Direct Statements
- Important verbatim or paraphrased statements representing critical stances.

## 5. Follow-Up Questions / Self-Check Points
- Key questions to test comprehension or investigate further.

Transcript:
\"\"\"{transcript}\"\"\""""
    }
}


class DocumentGenerator:
    def __init__(self):
        pass

    async def generate_document(
        self,
        transcript: str,
        template_id: str = "talking_points",
        provider: str = "offline",
        api_key: Optional[str] = None,
        custom_prompt: Optional[str] = None,
        model_name: Optional[str] = None,
        base_url: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Generates document markdown based on transcript and selected provider.
        """
        if not transcript or not transcript.strip():
            return {
                "success": False,
                "error": "Transcript is empty. Please transcribe audio first."
            }

        # Handle custom prompt template
        if template_id == "custom":
            system_instruction = "You are an intelligent AI document assistant. Follow the user's instructions meticulously."
            prompt = f"{custom_prompt or 'Summarize the following transcript and list key talking points:'}\n\nTranscript:\n\"\"\"{transcript}\"\"\""
            template_name = "Custom Request"
        else:
            tpl = DEFAULT_TEMPLATES.get(template_id, DEFAULT_TEMPLATES["talking_points"])
            system_instruction = tpl["system"]
            prompt = tpl["prompt"].format(transcript=transcript)
            template_name = tpl["name"]

        # 1. Google Gemini API
        if provider == "gemini":
            if not api_key:
                return {
                    "success": False,
                    "error": "Google Gemini API key is missing. Please enter your Gemini API key in settings or select 'Built-in Offline'."
                }
            return await self._call_gemini(api_key, system_instruction, prompt, model_name or "gemini-2.5-flash", template_name)

        # 2. OpenAI / Ollama Local LLM
        elif provider in ("openai", "ollama"):
            return await self._call_openai_compatible(
                api_key=api_key or "ollama",
                system_instruction=system_instruction,
                prompt=prompt,
                base_url=base_url or ("http://localhost:11434/v1" if provider == "ollama" else "https://api.openai.com/v1"),
                model_name=model_name or ("llama3" if provider == "ollama" else "gpt-4o-mini"),
                template_name=template_name
            )

        # 3. Built-in Offline Mode (Extractive NLP Engine)
        else:
            return self._generate_offline(transcript, template_id, template_name)

    async def _call_gemini(
        self,
        api_key: str,
        system_instruction: str,
        prompt: str,
        model_name: str,
        template_name: str
    ) -> Dict[str, Any]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        payload = {
            "contents": [
                {
                    "parts": [{"text": f"{system_instruction}\n\n{prompt}"}]
                }
            ],
            "generationConfig": {
                "temperature": 0.3,
                "maxOutputTokens": 4096
            }
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            try:
                response = await client.post(url, json=payload)
                if response.status_code != 200:
                    return {
                        "success": False,
                        "error": f"Gemini API Error ({response.status_code}): {response.text}"
                    }
                data = response.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                return {
                    "success": True,
                    "content": text,
                    "template": template_name,
                    "provider": f"Gemini ({model_name})"
                }
            except Exception as e:
                return {"success": False, "error": f"Failed to connect to Gemini API: {str(e)}"}

    async def _call_openai_compatible(
        self,
        api_key: str,
        system_instruction: str,
        prompt: str,
        base_url: str,
        model_name: str,
        template_name: str
    ) -> Dict[str, Any]:
        url = f"{base_url.rstrip('/')}/chat/completions"
        headers = {"Authorization": f"Bearer {api_key}"}
        payload = {
            "model": model_name,
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.3
        }

        async with httpx.AsyncClient(timeout=90.0) as client:
            try:
                response = await client.post(url, json=payload, headers=headers)
                if response.status_code != 200:
                    return {
                        "success": False,
                        "error": f"API Error ({response.status_code}): {response.text}"
                    }
                data = response.json()
                text = data["choices"][0]["message"]["content"]
                return {
                    "success": True,
                    "content": text,
                    "template": template_name,
                    "provider": f"OpenAI/Ollama ({model_name})"
                }
            except Exception as e:
                return {"success": False, "error": f"Failed to connect to API ({url}): {str(e)}"}

    def _generate_offline(self, transcript: str, template_id: str, template_name: str) -> Dict[str, Any]:
        """
        Intelligent offline extractive summarizer and document formatter.
        Runs 100% locally with zero external network or API keys.
        """
        # Split into sentences
        sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', transcript) if len(s.strip()) > 10]
        if not sentences:
            sentences = [transcript.strip()]

        # Extract numbers, percentages, dates
        figures = re.findall(r'\b(?:\d{1,4}%?|\d{4}|sejumlah \d+%?|tahun \d{4})\b', transcript, flags=re.IGNORECASE)
        unique_figures = list(dict.fromkeys(figures))

        # Identify action or key decision statements
        action_keywords = ["perlu", "akan", "hendaklah", "mesti", "cadang", "tindakan", "usaha", "objektif", "sasaran", "keputusan", "must", "should", "will", "require", "objective", "plan"]
        action_sentences = []
        for s in sentences:
            if any(kw in s.lower() for kw in action_keywords):
                action_sentences.append(s)

        # Executive summary: take leading 2-3 most substantial sentences
        exec_summary = " ".join(sentences[:min(3, len(sentences))])

        if template_id == "custom":
            # For custom / polish requests in offline mode: clean capitalization and punctuation
            cleaned_sents = [s[0].upper() + s[1:] if len(s) > 1 else s.upper() for s in sentences]
            doc_md = ". ".join(cleaned_sents)
            if not doc_md.endswith(('.', '!', '?')):
                doc_md += "."
            return {
                "success": True,
                "content": doc_md,
                "template": template_name,
                "provider": "Built-in Offline Polisher"
            }

        elif template_id == "meeting_minutes":
            doc_md = f"""# 📋 MINIT MESYUARAT / MEETING MINUTES

**Status:** Draf Rasmi Berdasarkan Transkripsi Rakaman  
**Sumber:** Malaysian Whisper Speech-to-Text  
**Format:** Minit Mesyuarat Piawai  

---

## 1. Perutusan Pengerusi / Intisari Perbincangan
{exec_summary}

## 2. Perkara-Perkara Yang Dibincangkan
"""
            for i, sent in enumerate(sentences[1:min(8, len(sentences))], start=1):
                doc_md += f"- **Perkara 2.{i}:** {sent}\n"

            doc_md += """
## 3. Keputusan & Ketetapan Mesyuarat
- Mesyuarat mengambil maklum laporan dan unjuran yang telah dibentangkan.
- Pihak berkenaan bersetuju meneruskan tindakan susulan mengikut ketetapan yang digariskan.

## 4. Jadual Tindakan (Action Items)
| Bil | Tindakan Diperlukan | Tanggungjawab | Tarikh Sasaran | Status |
|:---:|:---|:---:|:---:|:---:|
"""
            if action_sentences:
                for idx, act in enumerate(action_sentences[:4], start=1):
                    # Truncate clean
                    act_clean = act[:90] + "..." if len(act) > 90 else act
                    doc_md += f"| {idx} | {act_clean} | Bahagian / Urus Setia | Dalam Tindakan | Berterusan |\n"
            else:
                doc_md += "| 1 | Melaksanakan pelan tindakan berdasarkan keputusan perbincangan | Pegawai Bertanggungjawab | Segera | Untuk Tindakan |\n"

            doc_md += """
## 5. Hal-hal Lain
- Tiada hal-hal lain berbangkit. Mesyuarat ditangguhkan dengan ucapan terima kasih.
"""

        elif template_id == "briefing_note":
            doc_md = f"""# 📑 NOTA TAKLIMAT / BRIEFING MEMORANDUM

**KEPADA:** Pengurusan Tertinggi  
**PERKARA:** Ringkasan Taklimat Eksekutif  
**STATUS:** Ringkasan Analisis Data  

---

## 1. Tujuan
Tujuan nota taklimat ini adalah untuk membentangkan intisari serta implikasi penting daripada sesi perbincangan yang telah dirakam.

## 2. Ringkasan Eksekutif & Latar Belakang
{exec_summary}

## 3. Penemuan Utama & Data Berkaitan
"""
            if unique_figures:
                doc_md += f"- **Angka & Unjuran Penting:** {', '.join(unique_figures)}\n"
            for s in sentences[:4]:
                doc_md += f"- {s}\n"

            doc_md += """
## 4. Implikasi Dasar & Pelaksanaan
- Memerlukan penyelarasan sistem sokongan dan pemantauan berkala bagi mencapai matlamat jangka panjang.
- Memastikan perancangan sumber tenaga dan kewangan mencukupi berasaskan data unjuran.

## 5. Syor & Tindakan Susulan
- Mencadangkan agar kertas cadangan terperinci dikemukakan dalam mesyuarat pengurusan akan datang.
"""

        elif template_id == "study_notes":
            doc_md = f"""# 🎓 DETAILED STUDY & DISCUSSION NOTES

## 1. Core Subject Overview
{exec_summary}

## 2. Detailed Notes
"""
            for i, s in enumerate(sentences, start=1):
                doc_md += f"### Point {i}\n> {s}\n\n"

            doc_md += """## 3. Key Observations & Statistics
"""
            if unique_figures:
                for fig in unique_figures:
                    doc_md += f"- 📊 Data point: `{fig}`\n"
            else:
                doc_md += "- Sesi memfokuskan kepada perbincangan dasar dan perancangan strategik.\n"

        else:  # Default: talking_points
            doc_md = f"""# 📌 KEY TALKING POINTS & EXECUTIVE SUMMARY

## 1. Executive Summary (Ringkasan Eksekutif)
{exec_summary}

## 2. Key Talking Points (Perkara Utama)
"""
            for s in sentences[:min(6, len(sentences))]:
                doc_md += f"- **{s[:35]}...** : {s}\n"

            doc_md += """
## 3. Angka, Fakta & Tarikh Disebut (Key Figures & Facts)
"""
            if unique_figures:
                for fig in unique_figures:
                    doc_md += f"- 🎯 `{fig}`\n"
            else:
                doc_md += "- Tiada angka khusus dikesan dalam ucapan.\n"

            doc_md += """
## 4. Kesimpulan & Tindakan Seterusnya (Next Steps)
"""
            if action_sentences:
                for act in action_sentences[:3]:
                    doc_md += f"- ⚡ {act}\n"
            else:
                doc_md += "- Memastikan pematuhan garis panduan dan memperkukuh pelaksanaan objektif yang digariskan.\n"

        return {
            "success": True,
            "content": doc_md,
            "template": template_name,
            "provider": "Built-in Offline Intelligence (NLP Extractor)"
        }


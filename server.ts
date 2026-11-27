import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '12mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.post('/api/parse-timetable', async (req, res) => {
    try {
      const {imageBase64, mimeType} = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({error: 'Missing timetable image data.'});
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          error:
            'AI timetable parsing is not configured on this server. You can continue using the manual timetable editor.',
          code: 'AI_UNAVAILABLE',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.split(',')[1]
        : imageBase64;
      const safeMime =
        typeof mimeType === 'string' && mimeType.startsWith('image/')
          ? mimeType
          : 'image/png';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: cleanBase64,
              },
            },
            {
              text:
                'Extract the college weekly class timetable from this image. ' +
                'Return every unique subject (with short code if visible, and whether it is a lab) and the weekly timetable entries mapped to days: Mon, Tue, Wed, Thu, Fri, Sat. ' +
                'For each slot, include period number (1-indexed), start and end timeSlot (e.g. "09:00 - 10:00"), subjectName (exact match to subjects list), and isLab boolean. ' +
                'Ignore lunch breaks or empty periods. If a lab spans multiple periods, either list each period or set periodsCount appropriately.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {type: Type.STRING, description: 'Full subject name'},
                    code: {type: Type.STRING, description: 'Course code if shown, else short abbreviation'},
                    isLab: {type: Type.BOOLEAN, description: 'True if lab or practical session'},
                  },
                  required: ['name', 'isLab'],
                },
              },
              timetable: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    day: {
                      type: Type.STRING,
                      description: 'Day of week: Mon, Tue, Wed, Thu, Fri, or Sat',
                    },
                    period: {type: Type.INTEGER, description: '1-based period number'},
                    timeSlot: {type: Type.STRING, description: 'Time range, e.g. 09:00 - 09:50'},
                    subjectName: {type: Type.STRING, description: 'Matching subject name'},
                    isLab: {type: Type.BOOLEAN, description: 'Whether this slot is a lab'},
                  },
                  required: ['day', 'period', 'timeSlot', 'subjectName', 'isLab'],
                },
              },
            },
            required: ['subjects', 'timetable'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Could not extract timetable entries from this image. Please review or enter subjects manually.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
        timetable: Array.isArray(parsed.timetable) ? parsed.timetable : [],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Timetable parsing failed.';
      res.status(500).json({
        error: `AI timetable extraction failed: ${message}`,
        code: 'AI_ERROR',
      });
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Attendly server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

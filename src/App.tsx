/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import html2canvas from 'html2canvas';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { Copy, FileText, Loader2, Check, Wand2, AlertCircle, Key, Settings, Save, Download, Image as ImageIcon, Files, Layout, FileCode, Activity, Zap, Play, RotateCcw, Clock, BarChart3, Globe } from 'lucide-react';

interface StoryData {
  title: string;
  mo9adima: string;
  story: string;
  nasai7: string;
  khatima: string;
}

interface SafetyReport {
  original: string;
  replacement: string;
}

interface ComplianceResult {
  cleanStory: string;
  changes: SafetyReport[];
}

type BatchStatus = 'Waiting' | 'Processing' | 'Completed' | 'Failed';

interface BatchGroup {
  id: number;
  rows: string[][];
  status: BatchStatus;
  processedCount: number;
  failedCount: number;
  results: any[];
  error?: string;
}

interface GlobalStats {
  totalProcessed: number;
  totalRows: number;
  speed: number;
  startTime: number | null;
}

const MAX_RETRIES = 3;
const INITIAL_BACKOFF = 2000;

export default function App() {
  const [activeTab, setActiveTab] = useState<'single' | 'optimized' | 'bulk' | 'bulk_optimized' | 'bulk_wordpress'>('single');
  const [story, setStory] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualTitleResult, setManualTitleResult] = useState<string | null>(null);
  const [isCheckingTitle, setIsCheckingTitle] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [safetyReport, setSafetyReport] = useState<SafetyReport[]>([]);
  const [generatedHtml, setGeneratedHtml] = useState('');
  const [articleId, setArticleId] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [currentParts, setCurrentParts] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBulkLoading, setIsBulkLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });
  const [bulkResults, setBulkResults] = useState<any[]>([]);

  // Bulk CSV Processing System State
  const [maxParallelWorkers, setMaxParallelWorkers] = useState(5);
  const [batchSize, setBatchSize] = useState(50);
  const [batches, setBatches] = useState<BatchGroup[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCurrentJobOptimized, setIsCurrentJobOptimized] = useState(false);
  const [globalStats, setGlobalStats] = useState<GlobalStats>({
    totalProcessed: 0,
    totalRows: 0,
    speed: 0,
    startTime: null
  });

  const statsIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const processStoryItem = async (inputTitle: string, inputStory: string, optimized: boolean = false, articleId: string = '') => {
    // Step 1: AdSense Compliance Filter
    const complianceResult = await runAdSenseComplianceFilter(inputStory);
    const cleanStory = complianceResult.cleanStory;

    // Step 2: Story generation
    const data = await generateWithRetry(0, cleanStory);

    // Step 3: AdSense Title Filter
    const rawTitle = inputTitle || data.title;
    const finalTitle = await filterTitle(rawTitle);

    // Step 4: Story splitting into exactly 3 balanced chunks
    const words = data.story.split(/\s+/);
    const storyParts: string[] = [];
    const totalWords = words.length;
    const wordsPerChunk = Math.ceil(totalWords / 3);
    
    for (let i = 0; i < 3; i++) {
      const start = i * wordsPerChunk;
      const end = i === 2 ? totalWords : Math.min((i + 1) * wordsPerChunk, totalWords);
      const part = words.slice(start, end).join(' ');
      storyParts.push(part || " ");
    }

    // Step 5: Image generation
    const capturedImages = await captureImages(storyParts, optimized);

    // Step 6: HTML generation
    const formatParagraphs = (text: string) => {
      return text.split('\n').filter(p => p.trim()).map(p => `<p>${p.trim()}</p>`).join('\n');
    };

    const htmlTemplate = `
<style>
.article-container { max-width: 800px; margin: 0 auto; font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
${optimized ? '' : '.story-image { width: 100%; height: auto; display: block; margin: 40px auto; border-radius: 10px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }'}
h1 { text-align: center; margin-bottom: 20px; color: #111; }
h3 { margin-top: 40px; color: #222; }
p { margin-bottom: 20px; }
</style>

<div class="article-container">
<h1 style="margin-bottom: 5px;">${finalTitle}</h1>
${optimized && articleId ? `<div style="text-align: center; font-weight: bold; font-size: 14px; color: #666; margin-bottom: 30px;">ID: ${articleId}</div>` : ''}

ADSENSE_CODE_1

${formatParagraphs(data.mo9adima)}

${capturedImages.map((img, idx) => {
  if (optimized) {
    return `
<div style="text-align: center; margin-top: 40px; font-weight: bold; color: #444; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;">STORY PART ${idx + 1}</div>
<img class="story-image" 
     src="${img.url}" 
     width="${img.width}" 
     height="${img.height}" 
     alt="story_image_${idx + 1}.jpg"
     style="max-width:100%;height:auto;display:block;margin:10px auto 40px auto;border-radius:8px;">
${idx < 4 ? `ADSENSE_CODE_${idx + 2}` : ''}`;
  } else {
    return `
<img src="${img.url}" alt="story_image_${idx + 1}.jpg" class="story-image">
${idx < 4 ? `ADSENSE_CODE_${idx + 2}` : ''}`;
  }
}).join('\n')}

<h3>Life Advice</h3>
${formatParagraphs(data.nasai7)}

<h3>Conclusion</h3>
${formatParagraphs(data.khatima)}
</div>
`.trim();

    let finalHtml = htmlTemplate;
    adsenseCodes.forEach((code, index) => {
      const placeholder = `ADSENSE_CODE_${index + 1}`;
      if (code.trim()) {
        finalHtml = finalHtml.replace(placeholder, code.trim());
      }
    });

    return {
      old_title: inputTitle,
      new_title: finalTitle,
      html: finalHtml,
      violating_text: complianceResult.changes.map(c => c.original).join(' | '),
      replacement_text: complianceResult.changes.map(c => c.replacement).join(' | '),
      images: capturedImages.map(img => img.url),
      data: data,
      wp_link: undefined as string | undefined,
      wp_status: undefined as string | undefined,
      wp_error: undefined as string | undefined
    };
  };

  const callAiApi = async (messages: any[], model: string = "gpt-4o-mini", response_format?: { type: "json_object" | "text" }) => {
    if (!openAiKey) {
      throw new Error("OpenAI API Key is missing. Please enter it in settings.");
    }

    const res = await fetch("/api/ai", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        apiKey: openAiKey,
        model,
        messages,
        response_format,
      }),
    });

    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || "Failed to communicate with AI API");
    }

    return await res.json();
  };

  const handleManualCheck = async () => {
    if (!manualTitle.trim()) return;
    if (!isKeySaved) {
      setShowSettings(true);
      setError("Please save your OpenAI API key first.");
      return;
    }

    setIsCheckingTitle(true);
    setManualTitleResult(null);
    try {
      const response = await callAiApi([
        {
          role: "system",
          content: `You are a strict Google AdSense title compliance reviewer.

Your task is to analyze a title and verify if it is fully compliant with Google AdSense advertiser-friendly content policies.

Carefully check if the title contains any words or phrases related to:

• Adult or sexual content (porn, pornography, sex, sexual acts, nude, naked, fetish, masturbation, prostitution, escort, etc.)
• Violence or disturbing events (kill, murder, rape, blood, torture, abuse, attack, etc.)
• Hate speech or harassment
• Illegal activities (drugs, theft, scams, weapons, etc.)
• Shocking or sensational content
• Misleading clickbait or exaggerated claims
• Sensitive topics such as suicide or self-harm

IMPORTANT RULE:
Even if the word appears in a neutral discussion, explicit adult words must still be considered a violation for AdSense titles.

OUTPUT RULES:

1. If the title is fully compliant with Google AdSense policies, return:
VALID

2. If the title contains any violating word or risky phrase:
Do NOT rewrite the title.

Instead:
• Keep only the safe beginning of the title
• Replace the rest of the title with "..."

Example:

Input:
"My Brother Stole My Wife and Destroyed My Life"

Output:
"My Brother..."

Return ONLY the final result.
Do NOT include explanations.
Do NOT add extra text.`
          },
          {
            role: "user",
            content: `Input Title: ${manualTitle}`
          }
        ]);

      const result = response.choices[0].message.content?.trim() || 'VALID';
      setManualTitleResult(result);
    } catch (err: any) {
      console.error(err);
      setError("Failed to check title. Please check your API key.");
    } finally {
      setIsCheckingTitle(false);
    }
  };
  
  // OpenAI API Key state
  const [openAiKey, setOpenAiKey] = useState('');
  const [adsenseCodes, setAdsenseCodes] = useState<string[]>(['', '', '', '']);
  const [bloggerBlogId, setBloggerBlogId] = useState('');
  const [bloggerToken, setBloggerToken] = useState('');
  const [isKeySaved, setIsKeySaved] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishStatus, setPublishStatus] = useState<{ success: boolean; message: string } | null>(null);
  // WordPress Integration State
  const [wpUrl, setWpUrl] = useState('');
  const [wpUsername, setWpUsername] = useState('');
  const [wpAppPassword, setWpAppPassword] = useState('');
  const [wpPostStatus, setWpPostStatus] = useState<'draft' | 'publish' | 'future'>('draft');
  const [wpScheduledDate, setWpScheduledDate] = useState('');
  const [autoPublishWp, setAutoPublishWp] = useState(false);
  const [autoPublishBlogger, setAutoPublishBlogger] = useState(false);
  const [autoPublishSingle, setAutoPublishSingle] = useState(false);
  const [bulkPostStatus, setBulkPostStatus] = useState<'publish' | 'draft'>('publish');
  const [bulkStartDate, setBulkStartDate] = useState(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [bulkEndDate, setBulkEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [bulkDistributionMode, setBulkDistributionMode] = useState<'sequential' | 'random'>('sequential');

  const base64ToBlob = (base64: string, type: string) => {
    const byteString = atob(base64.split(',')[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type });
  };

  const publishToWordPress = async (title: string, content: string, imageUrls: string[], overrideStatus?: 'draft' | 'publish' | 'future') => {
    if (!wpUrl || !wpUsername || !wpAppPassword) {
      throw new Error("WordPress URL, Username, and Application Password are required.");
    }

    const auth = btoa(`${wpUsername}:${wpAppPassword}`);
    let featuredImageId: number | null = null;

    // Upload first image as featured image if available
    if (imageUrls && imageUrls.length > 0) {
      const imgBlob = base64ToBlob(imageUrls[0], 'image/jpeg');
      const formData = new FormData();
      formData.append('file', imgBlob, `featured-image-${Date.now()}.jpg`);
      formData.append('title', title);

      const mediaResponse = await fetch(`${wpUrl.replace(/\/$/, '')}/wp-json/wp/v2/media`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
        },
        body: formData,
      });

      if (mediaResponse.ok) {
        const mediaData = await mediaResponse.json();
        featuredImageId = mediaData.id;
      } else {
        console.warn("Failed to upload featured image to WordPress");
      }
    }

    const postData: any = {
      title,
      content,
      status: overrideStatus || wpPostStatus,
    };

    if (featuredImageId) {
      postData.featured_media = featuredImageId;
    }

    if ((overrideStatus || wpPostStatus) === 'future' && wpScheduledDate) {
      postData.date = new Date(wpScheduledDate).toISOString();
    }

    const response = await fetch(`${wpUrl.replace(/\/$/, '')}/wp-json/wp/v2/posts`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(postData),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || "Failed to publish to WordPress.");
    }

    return await response.json();
  };

  const publishToBlogger = async (title: string, content: string, isDraft: boolean = false) => {
    if (!bloggerBlogId || !bloggerToken) {
      throw new Error("Blogger Blog ID and Access Token are required.");
    }

    const response = await fetch(`https://www.googleapis.com/blogger/v3/blogs/${bloggerBlogId}/posts/?isDraft=${isDraft}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${bloggerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        kind: 'blogger#post',
        title: title,
        content: content,
        isDraft: isDraft,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || "Failed to publish to Blogger.");
    }

    return await response.json();
  };

  const generateDistributedDates = (count: number, startDateStr: string, endDateStr: string, mode: 'sequential' | 'random'): Date[] => {
    const startMs = new Date(startDateStr + 'T00:00:00').getTime();
    const endMs = new Date(endDateStr + 'T23:59:59').getTime();
    
    let actualStart = Math.min(startMs, endMs);
    let actualEnd = Math.max(startMs, endMs);
    
    if (isNaN(actualStart)) actualStart = Date.now();
    if (isNaN(actualEnd)) actualEnd = actualStart + 7 * 24 * 60 * 60 * 1000;
    
    const dates: Date[] = [];
    
    if (count <= 1) {
      dates.push(new Date(actualStart));
      return dates;
    }
    
    const range = actualEnd - actualStart;
    
    if (mode === 'sequential') {
      const step = range > 0 ? range / (count - 1) : 60000;
      for (let i = 0; i < count; i++) {
        dates.push(new Date(actualStart + i * step));
      }
    } else {
      const randoms: number[] = [];
      for (let i = 0; i < count; i++) {
        randoms.push(Math.random());
      }
      randoms.sort((a, b) => a - b);
      
      let lastTime = actualStart;
      for (let i = 0; i < count; i++) {
        const proposedTime = actualStart + randoms[i] * range;
        const minGap = range > count * 60000 ? 60000 : (range > count * 1000 ? 1000 : 1);
        const time = i === 0 ? Math.max(actualStart, proposedTime) : Math.max(lastTime + minGap, proposedTime);
        dates.push(new Date(time));
        lastTime = time;
      }
    }
    
    return dates;
  };

  const generateBloggerXml = (posts: { title: string; html: string }[], isDraft: boolean = true) => {
    const now = new Date().toISOString();
    const escapeXml = (str: string) => (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const distributedDates = generateDistributedDates(posts.length, bulkStartDate, bulkEndDate, bulkDistributionMode);

    const entries = posts.map((post, index) => {
      const postDateIso = (distributedDates[index] || new Date()).toISOString();
      return `
  <entry>
    <id>tag:blogger.com,1999:blog-0.post-${index + 1}</id>
    <published>${postDateIso}</published>
    <updated>${postDateIso}</updated>
    <category scheme='http://schemas.google.com/g/2005#kind' term='http://schemas.google.com/blogger/2008/kind#post'/>
    <title type='text'>${escapeXml(post.title)}</title>
    <content type='html'><![CDATA[${post.html}]]></content>
    <app:control>
      <app:draft>${isDraft ? 'yes' : 'no'}</app:draft>
    </app:control>
  </entry>`;
    }).join('');

    const feedUpdated = distributedDates.length > 0 ? (distributedDates[distributedDates.length - 1] || new Date()).toISOString() : now;

    return `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' 
      xmlns:openSearch='http://a9.com/-/spec/opensearch/1.1/' 
      xmlns:gd='http://schemas.google.com/g/2005' 
      xmlns:thr='http://purl.org/syndication/thread/1.0'
      xmlns:app='http://www.w3.org/2007/app'>
  <id>tag:blogger.com,1999:blog-0</id>
  <updated>${feedUpdated}</updated>
  <title type='text'>Blogger Export</title>
  <link rel='http://schemas.google.com/g/2005#feed' type='application/atom+xml' href='http://www.blogger.com/feeds/0/posts/default'/>
  <author>
    <name>Blogger Export</name>
  </author>
  <generator version='7.00' uri='http://www.blogger.com'>Blogger</generator>
  ${entries}
</feed>`;
  };

  const downloadBloggerXml = (posts: { title: string; html: string }[], filename: string, isDraft: boolean = true) => {
    if (posts.length === 0) return;
    const xml = generateBloggerXml(posts, isDraft);
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
    saveAs(blob, filename);
  };

  // Refs for hidden story cards to capture
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const savedKey = localStorage.getItem('openai_api_key');
    const savedAdsense = localStorage.getItem('adsense_codes');
    const savedBlogId = localStorage.getItem('blogger_blog_id');
    const savedBloggerToken = localStorage.getItem('blogger_token');
    
    if (savedKey) {
      setOpenAiKey(savedKey);
      setIsKeySaved(true);
    } else {
      setShowSettings(true);
    }

    if (savedAdsense) {
      try {
        setAdsenseCodes(JSON.parse(savedAdsense));
      } catch (e) {
        console.error("Failed to parse saved AdSense codes");
      }
    }

    if (savedBlogId) setBloggerBlogId(savedBlogId);
    if (savedBloggerToken) setBloggerToken(savedBloggerToken);
    
    const savedWpUrl = localStorage.getItem('wp_url');
    const savedWpUsername = localStorage.getItem('wp_username');
    const savedWpAppPassword = localStorage.getItem('wp_app_password');
    if (savedWpUrl) setWpUrl(savedWpUrl);
    if (savedWpUsername) setWpUsername(savedWpUsername);
    if (savedWpAppPassword) setWpAppPassword(savedWpAppPassword);

    const savedArticleId = localStorage.getItem('article_id');
    if (savedArticleId) setArticleId(savedArticleId);
  }, []);

  const saveSettings = () => {
    if (openAiKey.trim()) {
      localStorage.setItem('openai_api_key', openAiKey.trim());
      localStorage.setItem('adsense_codes', JSON.stringify(adsenseCodes));
      localStorage.setItem('blogger_blog_id', bloggerBlogId.trim());
      localStorage.setItem('blogger_token', bloggerToken.trim());
      localStorage.setItem('wp_url', wpUrl.trim());
      localStorage.setItem('wp_username', wpUsername.trim());
      localStorage.setItem('wp_app_password', wpAppPassword.trim());
      setIsKeySaved(true);
      setShowSettings(false);
      setError(null);
    } else {
      setError("OpenAI API Key is required.");
    }
  };

  const generateWithRetry = async (retryCount = 0, cleanStory: string): Promise<StoryData> => {
    try {
      const response = await callAiApi([
        {
          role: "system",
          content: "You are a professional content creator. You convert stories into AdSense-safe article structures. You must return a JSON object with the following fields: title (string), mo9adima (short intro string), story (the full cleaned story string), nasai7 (life advice string), khatima (positive conclusion string)."
        },
        {
          role: "user",
          content: `Convert this story into an AdSense-safe article structure. 
          
          TASK:
          1. Return the full cleaned STORY in the 'story' field. 
          IMPORTANT: You MUST use the text from the STORY provided below exactly as it is. Do not rewrite or change the wording of the story during cleaning.
          
          2. Generate a catchy title based on the story.
          3. Generate a short neutral introduction (Mo9adima).
          
          4. Generate a VERY DETAILED and thoughtful life advice/reflection section (Nasai7) inspired by the story. 
          This section must be long (at least 3-4 paragraphs) and cover:
          - Mental health and emotional well-being (stress, anxiety, trauma, depression).
          - Healthy coping strategies (communication, self-reflection, boundaries, self-care).
          - The importance of seeking help from qualified professionals like licensed therapists or counselors for serious situations.
          - The importance of understanding legal rights in cases of conflict or serious incidents, suggesting consultation with a qualified lawyer or legal advisor.
          - The tone must be supportive, educational, and thoughtful. Do NOT provide medical diagnoses or specific legal instructions.
          
          5. Generate a thoughtful and meaningful conclusion (Khatima) that:
          - Summarizes the main lessons and encourages reflection on emotional well-being and personal growth.
          - Highlights how difficult experiences affect mental health and reminds readers that psychological well-being is essential.
          - Encourages seeking support from trusted individuals or qualified professionals (therapists, counselors, mental health specialists).
          - Briefly mentions the importance of understanding legal rights in complex situations, suggesting consultation with legal professionals or lawyers.
          - Maintains a positive, supportive, and encouraging tone, leaving the reader with hope and awareness.
          - Avoids medical diagnoses or specific legal instructions.
          
          STORY:
          ${cleanStory}`
        }
      ], "gpt-4o-mini", { type: "json_object" });

      const content = response.choices[0].message.content;
      if (!content) throw new Error("No content received from OpenAI");
      
      return JSON.parse(content) as StoryData;
    } catch (err: any) {
      const isRateLimit = err.status === 429 || err.message?.includes('Rate limit');
      
      if (isRateLimit && retryCount < MAX_RETRIES) {
        const delay = INITIAL_BACKOFF * Math.pow(2, retryCount);
        await new Promise(resolve => setTimeout(resolve, delay));
        return generateWithRetry(retryCount + 1, cleanStory);
      }
      throw err;
    }
  };

  const captureImages = async (parts: string[], optimized: boolean = false): Promise<{ url: string; width: number; height: number }[]> => {
    const capturedImages: { url: string; width: number; height: number }[] = [];
    
    // Set parts to state to trigger render in hidden div
    setCurrentParts(parts);
    
    // Wait for DOM to update
    await new Promise(resolve => setTimeout(resolve, 800));

    for (let i = 0; i < parts.length; i++) {
      const element = cardRefs.current[i];
      if (element) {
        const canvas = await html2canvas(element, {
          backgroundColor: '#ffffff',
          scale: optimized ? 0.875 : 2, // 800 * 0.875 = 700px
          logging: false,
          useCORS: true,
          width: 800,
          windowWidth: 800
        });
        const dataUrl = canvas.toDataURL('image/jpeg', optimized ? 0.75 : 0.85);
        capturedImages.push({
          url: dataUrl,
          width: canvas.width,
          height: canvas.height
        });
      }
    }
    return capturedImages;
  };

  const filterTitle = async (title: string): Promise<string> => {
    try {
      const response = await callAiApi([
        {
          role: "system",
          content: `You are a strict Google AdSense title compliance reviewer.

Your task is to analyze a title and verify if it is fully compliant with Google AdSense advertiser-friendly content policies.

Carefully check if the title contains any words or phrases related to:

• Adult or sexual content (porn, pornography, sex, sexual acts, nude, naked, fetish, masturbation, prostitution, escort, etc.)
• Violence or disturbing events (kill, murder, rape, blood, torture, abuse, attack, etc.)
• Hate speech or harassment
• Illegal activities (drugs, theft, scams, weapons, etc.)
• Shocking or sensational content
• Misleading clickbait or exaggerated claims
• Sensitive topics such as suicide or self-harm

IMPORTANT RULE:
Even if the word appears in a neutral discussion, explicit adult words must still be considered a violation for AdSense titles.

OUTPUT RULES:

1. If the title is fully compliant with Google AdSense policies, return:
VALID

2. If the title contains any violating word or risky phrase:
Do NOT rewrite the title.

Instead:
• Keep only the safe beginning of the title
• Replace the rest of the title with "..."

Example:

Input:
"My Brother Stole My Wife and Destroyed My Life"

Output:
"My Brother..."

Return ONLY the final result.
Do NOT include explanations.
Do NOT add extra text.`
          },
          {
            role: "user",
            content: `Input Title: ${title}`
          }
        ]);

      const result = response.choices[0].message.content?.trim() || 'VALID';
      return result === 'VALID' ? title : result;
    } catch (err) {
      console.error("Title filter error:", err);
      return title;
    }
  };

  const runAdSenseComplianceFilter = async (inputStory: string): Promise<ComplianceResult> => {
    if (!openAiKey) return { cleanStory: inputStory, changes: [] };

    try {
      const response = await callAiApi([
        {
          role: "system",
          content: `You are an expert editor specialized in Google AdSense policy compliance and text reconstruction.

Your task is to review a story, make it 100% compliant with Google AdSense policies, and fix any formatting issues caused by image row detection.

Instructions:
1. AdSense Compliance:
   - Detect any content that may violate AdSense policies (profanity, explicit sexual content, violence, hate speech, illegal activities, harassment, shocking or disturbing descriptions).
   - Rewrite ONLY the problematic parts using safe, neutral, advertiser-friendly language.

2. Text Reconstruction (Fixing Broken Lines):
   - The input text is often broken because each row of an image was detected as a separate line.
   - Merge split lines into complete sentences.
   - Combine rows that belong to the same sentence.
   - Remove unnecessary line breaks created by image row detection.
   - Rebuild the text as normal, natural, and readable paragraphs.
   - Only create a new line if there is a real paragraph break.

   Example of Broken Text:
   I'm
   not even kidding; she is open to it whenever,
   and most
   times wants it even more than I do.

   Correct Result:
   I'm not even kidding; she is open to it whenever, and most times wants it even more than I do.

3. General Rules:
   - Keep the original story structure and meaning.
   - Do NOT change the original words or meaning of the story (except for safety compliance).
   - Do NOT summarize or remove sections.

Return a JSON object with:
1. 'cleanStory': The full rewritten and reconstructed story.
2. 'changes': An array of objects, each with 'original' and 'replacement' fields, documenting every word or sentence that was changed for AdSense compliance. If no changes were needed, return an empty array.

IMPORTANT RULE:
Return ONLY the final clean story text and the list of changes in the specified JSON format.
Do NOT include explanations.`
          },
          {
            role: "user",
            content: inputStory
          }
        ], "gpt-4o-mini", { type: "json_object" });

      const content = response.choices[0].message.content;
      if (!content) throw new Error("No content received from OpenAI");
      
      return JSON.parse(content) as ComplianceResult;
    } catch (err) {
      console.error("AdSense Compliance Filter error:", err);
      return { cleanStory: inputStory, changes: [] };
    }
  };

  const handleConvert = async () => {
    if (!story.trim()) return;
    if (!isKeySaved) {
      setShowSettings(true);
      setError("Please save your OpenAI API key first.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setSafetyReport([]);
    setGeneratedHtml('');
    setImages([]);
    setCurrentParts([]);

    try {
      const result = await processStoryItem(story ? '' : '', story, activeTab === 'optimized', articleId);
      
      setSafetyReport(result.violating_text ? result.violating_text.split(' | ').map((v, i) => ({
        original: v,
        replacement: result.replacement_text.split(' | ')[i]
      })) : []);
      
      setImages(result.images);
      setGeneratedHtml(result.html);

      // Auto-publish if enabled
      if (autoPublishSingle && bloggerBlogId && bloggerToken) {
        try {
          await publishToBlogger(result.new_title, result.html);
          setPublishStatus({ success: true, message: "Article generated and published successfully to Blogger!" });
        } catch (publishErr: any) {
          console.error("Auto-publish error:", publishErr);
          setPublishStatus({ success: false, message: `Article generated, but auto-publish failed: ${publishErr.message}` });
        }
      }
    } catch (err: any) {
      console.error(err);
      if (err.status === 401) {
        setError("Invalid OpenAI API Key. Please check your key in settings.");
        setShowSettings(true);
      } else {
        setError(err.message || "An error occurred while processing the story.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const downloadZip = async () => {
    if (images.length === 0) return;
    
    const zip = new JSZip();
    images.forEach((dataUrl, index) => {
      const base64Data = dataUrl.split(',')[1];
      zip.file(`story_image_${index + 1}.jpg`, base64Data, { base64: true });
    });
    
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, 'story_images.zip');
  };

  const downloadWpResultsCsv = () => {
    const allResults = batches.flatMap(b => b.results);
    if (allResults.length === 0) return;

    let csvContent = "title,status,post_url,error\n";
    allResults.forEach(r => {
      csvContent += `"${(r.new_title || '').replace(/"/g, '""')}",${r.wp_status || 'not published'},"${(r.wp_link || '').replace(/"/g, '""')}","${(r.wp_error || '').replace(/"/g, '""')}"\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `wordpress_results_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(generatedHtml);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const parseCSV = (text: string) => {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if ((char === '\r' || char === '\n') && !inQuotes) {
        if (currentField || currentRow.length > 0) {
          currentRow.push(currentField.trim());
          rows.push(currentRow);
          currentField = '';
          currentRow = [];
        }
        if (char === '\r' && nextChar === '\n') i++;
      } else {
        currentField += char;
      }
    }

    if (currentField || currentRow.length > 0) {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
    }

    return rows;
  };

  const handleBulkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isKeySaved) {
      setShowSettings(true);
      setError("Please save your OpenAI API key first.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const allRows = parseCSV(text);
      
      if (allRows.length === 0) return;

      // Skipping header if it exists
      const startIdx = (allRows[0][0]?.toLowerCase().includes('title') || allRows[0][1]?.toLowerCase().includes('story')) ? 1 : 0;
      const dataRows = allRows.slice(startIdx);
      
      // Split into batches
      const newBatches: BatchGroup[] = [];
      for (let i = 0; i < dataRows.length; i += batchSize) {
        newBatches.push({
          id: Math.floor(i / batchSize) + 1,
          rows: dataRows.slice(i, i + batchSize),
          status: 'Waiting',
          processedCount: 0,
          failedCount: 0,
          results: []
        });
      }

      setBatches(newBatches);
      setGlobalStats({
        totalProcessed: 0,
        totalRows: dataRows.length,
        speed: 0,
        startTime: Date.now()
      });
      setIsCurrentJobOptimized(activeTab === 'bulk_optimized' || activeTab === 'bulk_wordpress');
      setIsProcessing(true);
    };
    reader.readAsText(file);
  };

  // Effect to manage parallel workers
  useEffect(() => {
    if (!isProcessing) return;

    const activeWorkers = batches.filter(b => b.status === 'Processing').length;
    const waitingBatches = batches.filter(b => b.status === 'Waiting');

    if (activeWorkers < maxParallelWorkers && waitingBatches.length > 0) {
      const batchToProcess = waitingBatches[0];
      processBatch(batchToProcess.id);
    }

    // Check if all done
    if (batches.length > 0 && batches.every(b => b.status === 'Completed' || b.status === 'Failed')) {
      setIsProcessing(false);
      if (statsIntervalRef.current) clearInterval(statsIntervalRef.current);
    }
  }, [batches, isProcessing, maxParallelWorkers]);

  // Speed calculation interval
  useEffect(() => {
    if (isProcessing && !statsIntervalRef.current) {
      statsIntervalRef.current = setInterval(() => {
        setGlobalStats(prev => {
          if (!prev.startTime) return prev;
          const elapsedSeconds = (Date.now() - prev.startTime) / 1000;
          const speed = elapsedSeconds > 0 ? prev.totalProcessed / elapsedSeconds : 0;
          return { ...prev, speed };
        });
      }, 1000);
    } else if (!isProcessing && statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
      statsIntervalRef.current = null;
    }
    return () => {
      if (statsIntervalRef.current) clearInterval(statsIntervalRef.current);
    };
  }, [isProcessing]);

  const processBatch = async (batchId: number) => {
    setBatches(prev => prev.map(b => b.id === batchId ? { ...b, status: 'Processing' } : b));

    const batch = batches.find(b => b.id === batchId);
    if (!batch) return;

    const results: any[] = [];
    let processedInBatch = 0;
    let failedInBatch = 0;
    const publishedTitles = new Set<string>();

    for (let i = 0; i < batch.rows.length; i++) {
      try {
        const [title, storyText, rowId] = batch.rows[i];
        if (!storyText) {
          processedInBatch++;
          continue;
        }

        // Avoid duplicates in current batch or global results
        const currentTitle = title?.trim() || '';
        const isDuplicate = publishedTitles.has(currentTitle) || 
                           globalStats.totalRows > 0 && bulkResults.some(r => r.new_title === currentTitle);
        
        if (isDuplicate && currentTitle) {
          console.warn(`Skipping duplicate title: ${currentTitle}`);
          processedInBatch++;
          continue;
        }

        const result = await processStoryItem(title || '', storyText, isCurrentJobOptimized, rowId || '');
        
        // Auto-publish if enabled
        if (autoPublishBlogger && bloggerBlogId && bloggerToken) {
          try {
            await publishToBlogger(result.new_title, result.html, bulkPostStatus === 'draft');
          } catch (publishErr) {
            console.error(`Failed to auto-publish row ${i} in batch ${batchId} to Blogger:`, publishErr);
          }
        }

        if (autoPublishWp && wpUrl && wpUsername && wpAppPassword) {
          try {
            const wpResult = await publishToWordPress(result.new_title, result.html, result.images, bulkPostStatus);
            result.wp_link = wpResult.link;
            result.wp_status = wpResult.status;
          } catch (publishErr) {
            console.error(`Failed to auto-publish row ${i} in batch ${batchId} to WordPress:`, publishErr);
            result.wp_status = 'error';
            result.wp_error = (publishErr as Error).message;
          }
        }

        if (currentTitle) publishedTitles.add(currentTitle);
        results.push(result);
        processedInBatch++;
      } catch (err) {
        console.error(`Error processing row ${i} in batch ${batchId}:`, err);
        failedInBatch++;
        processedInBatch++;
      }

      // Update batch progress and global stats after each row
      setBatches(prev => prev.map(b => b.id === batchId ? { 
        ...b, 
        processedCount: processedInBatch,
        failedCount: failedInBatch,
        results: [...results]
      } : b));

      setGlobalStats(prev => ({
        ...prev,
        totalProcessed: prev.totalProcessed + 1
      }));
    }

    setBatches(prev => prev.map(b => b.id === batchId ? { 
      ...b, 
      status: failedInBatch === batch.rows.length ? 'Failed' : 'Completed'
    } : b));
  };

  const retryBatch = (batchId: number) => {
    setBatches(prev => prev.map(b => b.id === batchId ? { 
      ...b, 
      status: 'Waiting',
      processedCount: 0,
      failedCount: 0,
      results: []
    } : b));
    setIsProcessing(true);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        {/* Hidden Container for Image Capture */}
        <div className="fixed -left-[9999px] top-0">
          {currentParts.length > 0 && (
            <div className="flex flex-col gap-10">
              {currentParts.map((text, i) => (
                <div
                  key={i}
                  ref={(el) => (cardRefs.current[i] = el)}
                  style={{
                    background: 'white',
                    color: 'black',
                    fontSize: '32px',
                    lineHeight: '1.7',
                    padding: '20px',
                    width: '800px',
                    borderRadius: '10px',
                    fontFamily: 'Arial, sans-serif',
                    textAlign: 'left',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word'
                  }}
                >
                  {text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Header */}
        <header className="mb-8 text-center relative">
          <div className="absolute top-0 right-0 flex gap-2">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                isKeySaved 
                ? 'bg-zinc-100 text-zinc-700 border border-zinc-200' 
                : 'bg-amber-50 text-amber-700 border border-amber-100'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              {isKeySaved ? 'API Settings' : 'Setup Required'}
            </button>
          </div>
          
          <div className="inline-flex items-center justify-center p-3 bg-white rounded-2xl shadow-sm border border-zinc-200 mb-4">
            <Wand2 className="w-8 h-8 text-indigo-600" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 mb-2">
            Story to Image Article
          </h1>
          <p className="text-zinc-500 max-w-lg mx-auto">
            Powered by OpenAI. Converts story parts into high-quality JPG images for AdSense articles.
          </p>

          {/* Navigation Tabs */}
          <div className="flex justify-center mt-8">
            <div className="bg-white p-1 rounded-xl border border-zinc-200 shadow-sm flex flex-wrap justify-center gap-1">
              <button
                onClick={() => setActiveTab('single')}
                className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'single'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <FileText className="w-4 h-4" />
                Single
              </button>
              <button
                onClick={() => setActiveTab('optimized')}
                className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'optimized'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <Zap className="w-4 h-4" />
                Single – Optimized Image Size
              </button>
              <button
                onClick={() => setActiveTab('bulk')}
                className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'bulk'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <Files className="w-4 h-4" />
                Bulk Generator
              </button>
              <button
                onClick={() => setActiveTab('bulk_optimized')}
                className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'bulk_optimized'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <Zap className="w-4 h-4" />
                Bulk – Optimized Image Size
              </button>
              <button
                onClick={() => setActiveTab('bulk_wordpress')}
                className={`flex items-center gap-2 px-6 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === 'bulk_wordpress'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-zinc-500 hover:text-zinc-700 hover:bg-zinc-50'
                }`}
              >
                <Globe className="w-4 h-4" />
                Bulk – WordPress
              </button>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-8">
          {/* Settings Section */}
          {showSettings && (
            <section className="bg-white rounded-2xl shadow-sm border border-amber-200 p-6 animate-in fade-in slide-in-from-top-4 duration-300">
              <div className="flex items-center gap-2 mb-4 text-amber-700 font-semibold">
                <Settings className="w-5 h-5" />
                <h2>System Configuration</h2>
              </div>
              
              <div className="space-y-6">
                {/* OpenAI Key */}
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                    <Key className="w-3 h-3" /> OpenAI API Key
                  </label>
                  <input
                    type="password"
                    className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                    placeholder="sk-..."
                    value={openAiKey}
                    onChange={(e) => setOpenAiKey(e.target.value)}
                  />
                </div>

                {/* AdSense Codes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {adsenseCodes.map((code, i) => (
                    <div key={i}>
                      <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                        AdSense Code {i + 1}
                      </label>
                      <textarea
                        className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-[10px] font-mono h-24 resize-none"
                        placeholder={`<ins class="adsbygoogle"...`}
                        value={code}
                        onChange={(e) => {
                          const newCodes = [...adsenseCodes];
                          newCodes[i] = e.target.value;
                          setAdsenseCodes(newCodes);
                        }}
                      />
                    </div>
                  ))}
                </div>

                <button
                  onClick={saveSettings}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  Save All Settings
                </button>

                {/* Blogger Settings */}
                <div className="pt-6 border-t border-zinc-100">
                  <div className="flex items-center gap-2 mb-4 text-zinc-700 font-semibold">
                    <Layout className="w-4 h-4" />
                    <h3>Blogger Integration</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                        Blogger Blog ID
                      </label>
                      <input
                        type="text"
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                        placeholder="123456789..."
                        value={bloggerBlogId}
                        onChange={(e) => setBloggerBlogId(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                        Google Access Token (OAuth)
                      </label>
                      <input
                        type="password"
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                        placeholder="ya29.a0Af..."
                        value={bloggerToken}
                        onChange={(e) => setBloggerToken(e.target.value)}
                      />
                    </div>
                  </div>
                  <p className="mt-2 text-[10px] text-zinc-400">
                    Note: Creating posts requires an OAuth token with Blogger scope. API Keys are usually read-only.
                  </p>
                </div>

                {/* WordPress Settings */}
                <div className="pt-6 border-t border-zinc-100">
                  <div className="flex items-center gap-2 mb-4 text-zinc-700 font-semibold">
                    <Globe className="w-4 h-4 text-sky-600" />
                    <h3>WordPress Integration</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                        WordPress URL
                      </label>
                      <input
                        type="text"
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                        placeholder="https://yourblog.com"
                        value={wpUrl}
                        onChange={(e) => setWpUrl(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                        Username
                      </label>
                      <input
                        type="text"
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                        placeholder="admin"
                        value={wpUsername}
                        onChange={(e) => setWpUsername(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                        Application Password
                      </label>
                      <input
                        type="password"
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                        placeholder="abcd efgh ijkl mnop"
                        value={wpAppPassword}
                        onChange={(e) => setWpAppPassword(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-4 items-end">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                        Default Post Status
                      </label>
                      <select
                        value={wpPostStatus}
                        onChange={(e) => setWpPostStatus(e.target.value as any)}
                        className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                      >
                        <option value="draft">Draft</option>
                        <option value="publish">Publish</option>
                        <option value="future">Scheduled (Future)</option>
                      </select>
                    </div>
                    {wpPostStatus === 'future' && (
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                          Scheduled Date/Time
                        </label>
                        <input
                          type="datetime-local"
                          value={wpScheduledDate}
                          onChange={(e) => setWpScheduledDate(e.target.value)}
                          className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                        />
                      </div>
                    )}
                    <label className="flex items-center gap-2 px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl cursor-pointer hover:bg-zinc-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={autoPublishWp}
                        onChange={(e) => setAutoPublishWp(e.target.checked)}
                        className="w-4 h-4 text-indigo-600 rounded"
                      />
                      <span className="text-xs font-bold text-zinc-600 uppercase tracking-wider">Auto-Publish Bulk to WP</span>
                    </label>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'single' || activeTab === 'optimized' ? (
            <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-500">
              {/* Blogger Publish Status */}
              {publishStatus && (
                <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300 ${
                  publishStatus.success 
                  ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                  : 'bg-red-50 border-red-100 text-red-800'
                }`}>
                  <div className="flex items-center gap-3">
                    {publishStatus.success ? (
                      <Check className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-red-600" />
                    )}
                    <p className="text-sm font-medium">{publishStatus.message}</p>
                  </div>
                  <button 
                    onClick={() => setPublishStatus(null)}
                    className="text-xs font-bold uppercase tracking-wider opacity-50 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {/* Title Checker Section */}
              <section className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6">
                <div className="flex items-center gap-2 mb-4 text-zinc-700 font-medium">
                  <Check className="w-5 h-5 text-indigo-500" />
                  <h2>Title Checker (AdSense Policy)</h2>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className="flex-1 p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                    placeholder="Write your title here..."
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                  />
                  <button
                    onClick={handleManualCheck}
                    disabled={isCheckingTitle || !manualTitle.trim() || !isKeySaved}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-300 text-white font-semibold rounded-xl transition-all flex items-center gap-2 shadow-md shadow-indigo-100"
                  >
                    {isCheckingTitle ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    Check Title
                  </button>
                </div>
                {manualTitleResult && (
                  <div className={`mt-4 p-4 rounded-xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-300 ${
                    manualTitleResult === 'VALID' 
                    ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                    : 'bg-amber-50 border-amber-100 text-amber-800'
                  }`}>
                    {manualTitleResult === 'VALID' ? (
                      <Check className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-amber-600" />
                    )}
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider mb-0.5">Result</p>
                      <p className="font-medium">{manualTitleResult}</p>
                    </div>
                  </div>
                )}
              </section>

              {/* AdSense Safety Report Section */}
              {safetyReport.length > 0 && (
                <section className="bg-white rounded-2xl shadow-sm border border-indigo-200 p-6 animate-in fade-in slide-in-from-top-4 duration-300">
                  <div className="flex items-center gap-2 mb-4 text-indigo-700 font-semibold">
                    <AlertCircle className="w-5 h-5" />
                    <h2>AdSense Safety Report</h2>
                  </div>
                  <p className="text-sm text-zinc-600 mb-4">
                    The following parts of your story were modified to ensure 100% compliance with AdSense policies.
                  </p>
                  <div className="space-y-4">
                    {safetyReport.map((change, i) => (
                      <div key={i} className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-zinc-50 rounded-xl border border-zinc-100">
                        <div>
                          <span className="text-[10px] font-bold text-red-500 uppercase tracking-widest block mb-1">Original (Unsafe)</span>
                          <p className="text-sm text-zinc-700 italic">"{change.original}"</p>
                        </div>
                        <div className="md:border-l md:border-zinc-200 md:pl-4">
                          <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest block mb-1">Replacement (Safe)</span>
                          <p className="text-sm text-zinc-800 font-medium">"{change.replacement}"</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Input Section */}
              <section className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2 text-zinc-700 font-medium">
                    <FileText className="w-5 h-5" />
                    <h2>Input Story</h2>
                  </div>
                </div>

                {activeTab === 'optimized' && (
                  <div className="mb-4">
                    <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
                      ID
                    </label>
                    <input
                      type="text"
                      className="w-full p-3 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                      placeholder="Enter ID (e.g. 12345)"
                      value={articleId}
                      onChange={(e) => {
                        setArticleId(e.target.value);
                        localStorage.setItem('article_id', e.target.value);
                      }}
                    />
                  </div>
                )}

                <textarea
                  className="w-full h-64 p-4 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all outline-none resize-none text-lg"
                  placeholder="Paste your story here..."
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                />

                <div className="mt-4 flex items-center justify-end gap-2 bg-zinc-50 px-4 py-2 rounded-xl border border-zinc-200">
                  <input
                    type="checkbox"
                    id="auto-publish-single"
                    checked={autoPublishSingle}
                    onChange={(e) => setAutoPublishSingle(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                  />
                  <label htmlFor="auto-publish-single" className="text-xs font-semibold text-zinc-600 cursor-pointer select-none">
                    Auto-Publish to Blogger after generation
                  </label>
                </div>
                
                <button
                  onClick={handleConvert}
                  disabled={isLoading || !story.trim() || !isKeySaved}
                  className="mt-4 w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-300 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Generating Images & Article...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-5 h-5" />
                      Generate JPG Article
                    </>
                  )}
                </button>
                {error && (
                  <div className="mt-4 p-4 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="text-sm text-red-800">
                      <p className="font-semibold mb-1">Error</p>
                      <p>{error}</p>
                    </div>
                  </div>
                )}
              </section>

              {/* Output Section */}
              {generatedHtml && (
                <section className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2 text-zinc-700 font-medium">
                      <Check className="w-5 h-5 text-emerald-500" />
                      <h2>Generated Article</h2>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          if (!bloggerBlogId || !bloggerToken) {
                            setShowSettings(true);
                            setError("Blogger Blog ID and Access Token are required to publish.");
                            return;
                          }
                          setIsPublishing(true);
                          setPublishStatus(null);
                          try {
                            // Extract title from HTML (it's in <h1>)
                            const titleMatch = generatedHtml.match(/<h1>(.*?)<\/h1>/);
                            const title = titleMatch ? titleMatch[1] : "New Article";
                            await publishToBlogger(title, generatedHtml);
                            setPublishStatus({ success: true, message: "Article published successfully to Blogger!" });
                          } catch (err: any) {
                            setPublishStatus({ success: false, message: err.message });
                          } finally {
                            setIsPublishing(false);
                          }
                        }}
                        disabled={isPublishing}
                        className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition-all text-sm font-medium shadow-sm disabled:bg-orange-300"
                      >
                        {isPublishing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Layout className="w-4 h-4" />
                        )}
                        Publish to Blogger
                      </button>
                      <button
                        onClick={() => {
                          const titleMatch = generatedHtml.match(/<h1>(.*?)<\/h1>/);
                          const title = titleMatch ? titleMatch[1] : "New Article";
                          downloadBloggerXml([{ title, html: generatedHtml }], 'blogger_single_draft.xml');
                        }}
                        className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg transition-all text-sm font-medium shadow-sm"
                      >
                        <FileCode className="w-4 h-4" />
                        XML No Problem – Single
                      </button>
                      <button
                        onClick={downloadZip}
                        className="flex items-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg transition-all text-sm font-medium border border-indigo-100"
                      >
                        <Download className="w-4 h-4" />
                        Download JPGs (.zip)
                      </button>
                      <button
                        onClick={copyToClipboard}
                        className="flex items-center gap-2 px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg transition-all text-sm font-medium"
                      >
                        {copied ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600" />
                            Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            Copy HTML
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                    {images.map((img, i) => (
                      <div key={i} className="relative group aspect-[3/4] border border-zinc-200 rounded-lg overflow-hidden shadow-sm">
                        <img src={img} alt={`Part ${i+1}`} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="text-white text-[10px] font-bold uppercase tracking-wider">story_image_{i+1}.jpg</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="relative">
                    <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-4">HTML Code (with Base64 Images)</h3>
                    <pre className="w-full max-h-64 overflow-auto p-4 bg-zinc-900 text-zinc-300 rounded-xl font-mono text-[10px] leading-relaxed">
                      {generatedHtml}
                    </pre>
                  </div>

                  <div className="mt-8">
                    <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-4">Live Preview</h3>
                    <div 
                      className="border border-zinc-200 rounded-xl p-8 bg-zinc-50 overflow-auto max-h-[800px] shadow-inner"
                      dangerouslySetInnerHTML={{ __html: generatedHtml.replace(/ADSENSE_TITLE_CODE|ADSENSE_CODE_1|ADSENSE_CODE_2|ADSENSE_CODE_3|ADSENSE_END/g, '<div class="bg-zinc-200 border-2 border-dashed border-zinc-300 p-4 text-center text-zinc-400 text-[10px] my-4 rounded uppercase font-bold tracking-widest">AdSense Placeholder</div>') }}
                    />
                  </div>
                </section>
              )}
            </div>
          ) : (activeTab === 'bulk' || activeTab === 'bulk_optimized' || activeTab === 'bulk_wordpress') ? (
            <div className="space-y-6">
              {/* Bulk Settings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6">
                  <div className="flex items-center gap-2 text-zinc-700 font-medium mb-4">
                    <Settings className="w-5 h-5" />
                    <h2>Bulk Settings</h2>
                  </div>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1">
                          Batch Size (Rows per group)
                        </label>
                        <input
                          type="number"
                          value={batchSize}
                          onChange={(e) => setBatchSize(Math.max(1, parseInt(e.target.value) || 50))}
                          className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1">
                          Max Parallel Workers
                        </label>
                        <input
                          type="number"
                          value={maxParallelWorkers}
                          onChange={(e) => setMaxParallelWorkers(Math.max(1, parseInt(e.target.value) || 5))}
                          className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1">
                          Post Status
                        </label>
                        <select
                          value={bulkPostStatus}
                          onChange={(e) => setBulkPostStatus(e.target.value as 'publish' | 'draft')}
                          className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-zinc-700"
                        >
                          <option value="publish">Published</option>
                          <option value="draft">Draft</option>
                        </select>
                      </div>

                      <div className="pt-4 border-t border-zinc-100 space-y-3">
                        <div className="flex items-center gap-1.5 text-zinc-800 font-semibold text-xs uppercase tracking-wider">
                          <Clock className="w-4 h-4 text-indigo-500" />
                          <span>Post Date Distribution</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                              Start Date
                            </label>
                            <input
                              type="date"
                              value={bulkStartDate}
                              onChange={(e) => setBulkStartDate(e.target.value)}
                              className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-zinc-700"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                              End Date
                            </label>
                            <input
                              type="date"
                              value={bulkEndDate}
                              onChange={(e) => setBulkEndDate(e.target.value)}
                              className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-zinc-700"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">
                            Distribution Mode
                          </label>
                          <select
                            value={bulkDistributionMode}
                            onChange={(e) => setBulkDistributionMode(e.target.value as 'sequential' | 'random')}
                            className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-zinc-700"
                          >
                            <option value="sequential">Sequential</option>
                            <option value="random">Random Natural Distribution</option>
                          </select>
                        </div>
                      </div>

                    </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6 flex flex-col justify-center items-center text-center">
                  <Files className="w-12 h-12 text-indigo-500 mb-4" />
                  <h2 className="text-xl font-bold text-zinc-900 mb-2">Upload CSV</h2>
                  <p className="text-sm text-zinc-500 mb-6">
                    Upload a CSV file with 'title', 'story', and 'id' columns.
                  </p>
                  <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg shadow-indigo-200 flex items-center gap-2">
                    <Files className="w-5 h-5" />
                    Select CSV File
                    <input
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={handleBulkUpload}
                      disabled={isProcessing}
                    />
                  </label>
                </div>
              </div>

              {/* Global Stats Dashboard */}
              {batches.length > 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2 text-zinc-700 font-medium">
                      <BarChart3 className="w-5 h-5" />
                      <h2>Global Statistics</h2>
                    </div>
                    <button
                      onClick={() => {
                        const allResults = batches.flatMap(b => b.results);
                        if (allResults.length === 0) return;
                        const posts = allResults.map(r => ({ title: r.new_title, html: r.html }));
                        const isDraft = bulkPostStatus === 'draft';
                        downloadBloggerXml(posts, isDraft ? 'blogger_all_posts_draft.xml' : 'blogger_all_posts_published.xml', isDraft);
                      }}
                      disabled={batches.every(b => b.results.length === 0)}
                      className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-zinc-300 text-white rounded-lg transition-all text-sm font-medium shadow-sm"
                    >
                      <FileCode className="w-4 h-4" />
                      XML No Problem – All
                    </button>
                    {(activeTab === 'bulk_wordpress' || batches.some(b => b.results.some(r => r.wp_link))) && (
                      <button
                        onClick={downloadWpResultsCsv}
                        disabled={batches.every(b => b.results.length === 0)}
                        className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-zinc-300 text-white rounded-lg transition-all text-sm font-medium shadow-sm"
                      >
                        <Download className="w-4 h-4" />
                        Download Results CSV
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-100">
                      <p className="text-xs font-bold text-zinc-500 uppercase mb-1">Total Processed</p>
                      <div className="flex items-end gap-2">
                        <span className="text-2xl font-bold text-indigo-600">{globalStats.totalProcessed}</span>
                        <span className="text-sm text-zinc-400 mb-1">/ {globalStats.totalRows}</span>
                      </div>
                      <div className="w-full bg-zinc-200 h-1.5 rounded-full mt-3 overflow-hidden">
                        <div 
                          className="bg-indigo-600 h-full transition-all duration-500"
                          style={{ width: `${(globalStats.totalProcessed / globalStats.totalRows) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-100">
                      <p className="text-xs font-bold text-zinc-500 uppercase mb-1">Remaining</p>
                      <span className="text-2xl font-bold text-zinc-900">
                        {globalStats.totalRows - globalStats.totalProcessed}
                      </span>
                      <p className="text-xs text-zinc-400 mt-1">Posts left to process</p>
                    </div>
                    <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-100">
                      <p className="text-xs font-bold text-zinc-500 uppercase mb-1">Processing Speed</p>
                      <div className="flex items-center gap-2">
                        <Zap className="w-5 h-5 text-amber-500" />
                        <span className="text-2xl font-bold text-zinc-900">{globalStats.speed.toFixed(1)}</span>
                        <span className="text-sm text-zinc-400">posts/sec</span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">Real-time performance</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Batches List */}
              {batches.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-zinc-900">Processing Groups ({batches.length})</h3>
                    <div className="flex gap-4 text-xs font-bold uppercase tracking-wider">
                      <span className="flex items-center gap-1.5 text-zinc-400">
                        <div className="w-2 h-2 rounded-full bg-zinc-300" /> Waiting
                      </span>
                      <span className="flex items-center gap-1.5 text-indigo-500">
                        <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" /> Processing
                      </span>
                      <span className="flex items-center gap-1.5 text-emerald-500">
                        <div className="w-2 h-2 rounded-full bg-emerald-500" /> Completed
                      </span>
                      <span className="flex items-center gap-1.5 text-rose-500">
                        <div className="w-2 h-2 rounded-full bg-rose-500" /> Failed
                      </span>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-4">
                    {batches.map((batch) => (
                      <div 
                        key={batch.id}
                        className={`bg-white rounded-xl border p-4 transition-all ${
                          batch.status === 'Processing' ? 'border-indigo-200 ring-1 ring-indigo-100 shadow-md' : 
                          batch.status === 'Completed' ? 'border-emerald-100 bg-emerald-50/10' :
                          batch.status === 'Failed' ? 'border-rose-100 bg-rose-50/10' :
                          'border-zinc-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-4">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold ${
                              batch.status === 'Processing' ? 'bg-indigo-100 text-indigo-600' :
                              batch.status === 'Completed' ? 'bg-emerald-100 text-emerald-600' :
                              batch.status === 'Failed' ? 'bg-rose-100 text-rose-600' :
                              'bg-zinc-100 text-zinc-500'
                            }`}>
                              {batch.id}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-zinc-900">Group {batch.id}</h4>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  batch.status === 'Processing' ? 'bg-indigo-100 text-indigo-600' :
                                  batch.status === 'Completed' ? 'bg-emerald-100 text-emerald-600' :
                                  batch.status === 'Failed' ? 'bg-rose-100 text-rose-600' :
                                  'bg-zinc-100 text-zinc-500'
                                }`}>
                                  {batch.status}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-500">
                                {batch.rows.length} posts in this group
                              </p>
                            </div>
                          </div>

                          <div className="flex-1 max-w-xs">
                            <div className="flex justify-between text-[10px] font-bold text-zinc-500 uppercase mb-1">
                              <span>Progress: {batch.processedCount} / {batch.rows.length}</span>
                              <span>{Math.round((batch.processedCount / batch.rows.length) * 100)}%</span>
                            </div>
                            <div className="w-full bg-zinc-100 h-2 rounded-full overflow-hidden">
                              <div 
                                className={`h-full transition-all duration-300 ${
                                  batch.status === 'Processing' ? 'bg-indigo-500' :
                                  batch.status === 'Completed' ? 'bg-emerald-500' :
                                  batch.status === 'Failed' ? 'bg-rose-500' :
                                  'bg-zinc-300'
                                }`}
                                style={{ width: `${(batch.processedCount / batch.rows.length) * 100}%` }}
                              />
                            </div>
                            {batch.failedCount > 0 && (
                              <p className="text-[10px] text-rose-500 font-bold mt-1">
                                {batch.failedCount} posts failed
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {batch.results.length > 0 && (
                              <button
                                onClick={() => {
                                  const posts = batch.results.map(r => ({ title: r.new_title, html: r.html }));
                                  const isDraft = bulkPostStatus === 'draft';
                                  downloadBloggerXml(posts, isDraft ? `blogger_group_${batch.id}_draft.xml` : `blogger_group_${batch.id}_published.xml`, isDraft);
                                }}
                                className="p-2 text-zinc-400 hover:bg-zinc-100 hover:text-orange-600 rounded-lg transition-all"
                                title="XML No Problem – Group"
                              >
                                <FileCode className="w-5 h-5" />
                              </button>
                            )}
                            {(batch.status === 'Completed' || batch.status === 'Failed') && (
                              <button
                                onClick={() => retryBatch(batch.id)}
                                className="p-2 text-zinc-400 hover:bg-zinc-100 hover:text-indigo-600 rounded-lg transition-all"
                                title="Retry Group"
                              >
                                <RotateCcw className="w-5 h-5" />
                              </button>
                            )}
                            {batch.status === 'Processing' && (
                              <Loader2 className="w-5 h-5 text-indigo-500 animate-spin" />
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Helper component to render text for capture */}
      <div id="capture-portal" className="fixed -left-[9999px] top-0">
        {/* This will be dynamically populated by the handleConvert function */}
      </div>
    </div>
  );
}

/**
 * Zod validation schemas for API request validation.
 * Aligned with frontend TypeScript interfaces in app/src/services/api.ts
 */

const { z } = require('zod');

// ── Agent Config ──
const AgentConfigSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  platform: z.enum(['fastgpt', 'coze', 'bailian', 'dify', 'custom']),
  agentId: z.string().optional().default(''),
  apiKey: z.string().min(1),
  baseUrl: z.string().optional(),
  description: z.string().default(''),
  borderColor: z.string().default('#38F8FF'),
  systemPrompt: z.string().optional(),
  role: z.string().optional(),
  channels: z.array(z.enum(['text', 'voice'])).optional().default([]),
});

// ── Chat Message ──
const ChatMessageSchema = z.object({
  role: z.enum(['user', 'agent', 'system']),
  content: z.string().min(1),
});

// ── API Request Bodies ──
const SaveConfigBodySchema = z.object({
  agents: z.array(AgentConfigSchema).max(8),
  channels: z.array(z.enum(['text', 'voice'])).min(1),
  historyConfig: z.object({
    maxMessages: z.number().int().min(0).max(50).default(20),
  }).optional(),
});

const ChatBodySchema = z.object({
  session_id: z.string().min(1),
  messages: z.array(ChatMessageSchema).min(1),
  channel: z.enum(['text', 'voice']).default('text'),
});

const ChannelUpgradeBodySchema = z.object({
  session_id: z.string().min(1),
  target: z.enum(['text', 'voice']),
  reason: z.string().optional(),
});

// ── Query Params ──
const VoiceStartBodySchema = z.object({
  session_id: z.string().min(1),
});

const VoiceStopBodySchema = z.object({
  session_id: z.string().min(1),
});

// ── Session ID Param ──
const SessionIdParamSchema = z.object({
  sessionId: z.string().min(1),
});

// ── Agent Test ──
const TestAgentBodySchema = z.object({
  platform: z.enum(['fastgpt', 'coze', 'bailian', 'dify', 'custom']),
  agentId: z.string().optional().default(''),
  apiKey: z.string().min(1),
  baseUrl: z.string().optional(),
});

module.exports = {
  AgentConfigSchema,
  ChatMessageSchema,
  SaveConfigBodySchema,
  ChatBodySchema,
  ChannelUpgradeBodySchema,
  SessionIdParamSchema,
  TestAgentBodySchema,
  VoiceStartBodySchema,
  VoiceStopBodySchema,
};

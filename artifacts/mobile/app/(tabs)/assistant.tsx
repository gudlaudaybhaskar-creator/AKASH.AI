import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useMission, ChatMessage } from '@/context/MissionContext';
import { Skeleton } from '@/components/Skeleton';

const SUGGESTED = [
  'Why is Zone Alpha safest?',
  'Explain crater density.',
  'What does slope mean for landing?',
  'Suggest an alternate landing site.',
  'How confident is the analysis?',
];

export default function AssistantScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { chatMessages, sendChatMessage, isChatLoading, analysisResult } = useMission();
  const [input, setInput] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const topPad = Platform.OS === 'web' ? 67 : insets.top;
  const bottomPad = Platform.OS === 'web' ? 84 : insets.bottom;

  async function handleSend(text?: string) {
    const content = (text ?? input).trim();
    if (!content || isChatLoading) return;
    setInput('');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await sendChatMessage(content);
  }

  function renderMessage({ item }: { item: ChatMessage }) {
    const isUser = item.role === 'user';
    return (
      <View style={[styles.msgRow, isUser && styles.msgRowUser]}>
        {!isUser && (
          <View style={[styles.avatar, { backgroundColor: `${colors.primary}22`, borderColor: `${colors.primary}44` }]}>
            <Feather name="cpu" size={14} color={colors.primary} />
          </View>
        )}
        <View style={[
          styles.bubble,
          isUser
            ? { backgroundColor: `${colors.primary}22`, borderColor: `${colors.primary}40` }
            : { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder },
          isUser ? styles.bubbleUser : styles.bubbleAI,
        ]}>
          <Text style={[styles.bubbleText, { color: colors.foreground }]}>{item.content}</Text>
          <Text style={[styles.bubbleTime, { color: colors.outline }]}>
            {item.timestamp instanceof Date
              ? item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : ''}
          </Text>
        </View>
        {isUser && (
          <View style={[styles.avatar, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.glassBorder }]}>
            <Feather name="user" size={14} color={colors.mutedForeground} />
          </View>
        )}
      </View>
    );
  }

  const reversed = [...chatMessages].reverse();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 8, backgroundColor: colors.glassBackground, borderBottomColor: colors.glassBorder }]}>
        <View style={[styles.headerIcon, { backgroundColor: `${colors.primary}20`, borderColor: `${colors.primary}40` }]}>
          <Feather name="cpu" size={18} color={colors.primary} />
        </View>
        <View>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Nova AI</Text>
          <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>Strategic Operations Assistant</Text>
        </View>
        <View style={{ flex: 1 }} />
        <View style={[styles.onlineDot, { backgroundColor: colors.safe }]} />
        <Text style={[styles.onlineText, { color: colors.safe }]}>ONLINE</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        {/* Chat list */}
        {chatMessages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="message-square" size={36} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Ask Nova AI</Text>
            <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>
              {analysisResult
                ? 'Analysis loaded. Ask about landing zones, hazards, or confidence.'
                : 'Upload and analyse an image first for mission-specific answers.'}
            </Text>
            <View style={styles.suggestions}>
              {SUGGESTED.map(q => (
                <TouchableOpacity
                  key={q}
                  style={[styles.suggestion, { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder }]}
                  onPress={() => handleSend(q)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.suggestionText, { color: colors.foreground }]}>{q}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={reversed}
            keyExtractor={item => item.id}
            renderItem={renderMessage}
            inverted
            contentContainerStyle={[styles.list, { paddingBottom: 8 }]}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              isChatLoading ? (
                <View style={[styles.msgRow]}>
                  <View style={[styles.avatar, { backgroundColor: `${colors.primary}22`, borderColor: `${colors.primary}44` }]}>
                    <Feather name="cpu" size={14} color={colors.primary} />
                  </View>
                  <View style={[styles.bubble, styles.bubbleAI, { backgroundColor: colors.surfaceContainer, borderColor: colors.glassBorder }]}>
                    <View style={{ gap: 8 }}>
                      <Skeleton width={180} height={10} />
                      <Skeleton width={120} height={10} />
                      <Skeleton width={150} height={10} />
                    </View>
                  </View>
                </View>
              ) : null
            }
          />
        )}

        {/* Input bar */}
        <View style={[
          styles.inputBar,
          {
            backgroundColor: colors.glassBackground,
            borderTopColor: colors.glassBorder,
            marginBottom: bottomPad,
            paddingBottom: 8,
          },
        ]}>
          <TextInput
            style={[styles.input, { backgroundColor: colors.surfaceContainer, color: colors.foreground, borderColor: colors.glassBorder }]}
            value={input}
            onChangeText={setInput}
            placeholder="Ask about terrain, hazards, landing..."
            placeholderTextColor={colors.outline}
            returnKeyType="send"
            onSubmitEditing={() => handleSend()}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: input.trim() ? colors.primary : colors.surfaceContainerHigh }]}
            onPress={() => handleSend()}
            disabled={!input.trim() || isChatLoading}
            activeOpacity={0.85}
          >
            {isChatLoading
              ? <ActivityIndicator size="small" color={colors.primaryForeground} />
              : <Feather name="send" size={18} color={input.trim() ? colors.primaryForeground : colors.outline} />
            }
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  headerTitle: { fontSize: 17, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  headerSub: { fontSize: 11 },
  onlineDot: { width: 7, height: 7, borderRadius: 4 },
  onlineText: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.8 },
  emptyContainer: { flex: 1, alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 12 },
  emptyTitle: { fontSize: 20, fontWeight: '700' as const, fontFamily: 'Inter_700Bold' },
  emptyHint: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
  suggestions: { width: '100%', gap: 8, marginTop: 8 },
  suggestion: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  suggestionText: { fontSize: 13 },
  list: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '88%' },
  msgRowUser: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  bubble: { flex: 1, padding: 12, borderRadius: 16, borderWidth: 1, gap: 4 },
  bubbleAI: { borderTopLeftRadius: 4 },
  bubbleUser: { borderTopRightRadius: 4 },
  bubbleText: { fontSize: 14, lineHeight: 21 },
  bubbleTime: { fontSize: 10, textAlign: 'right' },
  inputBar: { paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  input: { flex: 1, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, maxHeight: 100 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});

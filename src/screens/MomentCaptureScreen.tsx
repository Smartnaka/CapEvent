import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Radius, Shadow, Spacing, Typography } from '@/src/design/tokens';
import { Button } from '@/src/components/Button';
import { useMoments } from '@/src/hooks/useMoments';
import { MomentType } from '@/src/types/moment';

const TIMELINE_ROUTE = '/(tabs)/summary';

const MODE_OPTIONS: Array<{ type: MomentType; label: string; icon: keyof typeof Feather.glyphMap }> = [
  { type: 'text', label: 'Note', icon: 'edit-3' },
  { type: 'photo', label: 'Photo', icon: 'camera' },
  { type: 'voice', label: 'Voice', icon: 'mic' },
];

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function normaliseTag(value: string): string | null {
  const tag = value
    .trim()
    .replace(/^#+/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toLowerCase();

  return tag.length > 0 ? tag.slice(0, 50) : null;
}

function buildTags(mode: MomentType, caption: string, selectedTags: string[]): string[] {
  const captionTags = caption
    .split(/\s+/)
    .map(normaliseTag)
    .filter((tag): tag is string => Boolean(tag))
    .filter((tag) => tag.length >= 4)
    .slice(0, 3);

  return Array.from(new Set([mode, ...selectedTags, ...captionTags])).slice(0, 10);
}

export function MomentCaptureScreen() {
  const router = useRouter();
  const captionInputRef = useRef<TextInput>(null);
  const { addMoment } = useMoments();
  const [mode, setMode] = useState<MomentType>('text');
  const [caption, setCaption] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const tagsForSave = useMemo(() => buildTags(mode, caption, selectedTags), [caption, mode, selectedTags]);
  const activeMediaUri = (mode === 'photo' ? photoUri : mode === 'voice' ? voiceUri : undefined) ?? undefined;

  const resetFeedback = () => {
    setError(null);
    setSuccess(null);
  };

  const changeMode = async (nextMode: MomentType) => {
    resetFeedback();
    if (recording && nextMode !== 'voice') {
      await stopRecording();
    }
    setMode(nextMode);
    if (nextMode === 'text') {
      requestAnimationFrame(() => captionInputRef.current?.focus());
    } else {
      Keyboard.dismiss();
    }
  };

  const addTag = () => {
    resetFeedback();
    const tag = normaliseTag(tagInput);
    if (!tag) {
      setError('Enter a tag name before adding it.');
      return;
    }
    if (selectedTags.includes(tag)) {
      setTagInput('');
      return;
    }
    if (selectedTags.length >= 9) {
      setError('You can add up to 9 custom tags.');
      return;
    }
    setSelectedTags((current) => [...current, tag]);
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    resetFeedback();
    setSelectedTags((current) => current.filter((item) => item !== tag));
  };

  const pickPhoto = async () => {
    resetFeedback();
    if (recording) {
      await stopRecording();
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Photo library permission is required to attach an existing photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [4, 5],
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setMode('photo');
      setPhotoUri(result.assets[0].uri);
      setSuccess('Photo attached. Add a caption or save it now.');
    }
  };

  const takePhoto = async () => {
    resetFeedback();
    if (recording) {
      await stopRecording();
    }

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('Camera permission is required to capture a photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [4, 5],
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setMode('photo');
      setPhotoUri(result.assets[0].uri);
      setSuccess('Photo captured. Add context, then save the moment.');
    }
  };

  const startRecording = async () => {
    resetFeedback();
    if (recording) {
      return;
    }

    const permission = await Audio.requestPermissionsAsync();
    if (!permission.granted) {
      setError('Microphone permission is required to record a voice moment.');
      return;
    }

    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const nextRecording = new Audio.Recording();
    nextRecording.setOnRecordingStatusUpdate((status) => {
      if (status.isRecording) {
        setRecordingDuration(status.durationMillis);
      }
    });
    await nextRecording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    await nextRecording.startAsync();
    setMode('voice');
    setVoiceUri(null);
    setRecordingDuration(0);
    setRecording(nextRecording);
  };

  const stopRecording = async () => {
    if (!recording) {
      return;
    }

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (uri) {
        setVoiceUri(uri);
        setSuccess(`Voice note recorded (${formatDuration(recordingDuration)}).`);
      } else {
        setError('Recording stopped, but no audio file was created.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not stop the recording.');
    } finally {
      setRecording(null);
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
    }
  };

  const clearMedia = async () => {
    resetFeedback();
    if (recording) {
      await stopRecording();
    }
    if (mode === 'photo') {
      setPhotoUri(null);
    }
    if (mode === 'voice') {
      setVoiceUri(null);
      setRecordingDuration(0);
    }
  };


  const resetDraft = async () => {
    await clearMedia();
    setCaption('');
    setTagInput('');
    setSelectedTags([]);
    setMode('text');
    setSuccess('Draft cleared.');
  };

  const onPrimaryCapture = async () => {
    if (mode === 'photo') {
      await takePhoto();
      return;
    }
    if (mode === 'voice') {
      if (recording) {
        await stopRecording();
      } else {
        await startRecording();
      }
      return;
    }
    captionInputRef.current?.focus();
  };

  const validateMoment = () => {
    const trimmedCaption = caption.trim();
    if (mode === 'text' && !trimmedCaption) {
      return 'Write a note before saving a text moment.';
    }
    if (mode === 'photo' && !photoUri) {
      return 'Capture or attach a real photo before saving a photo moment.';
    }
    if (mode === 'voice' && recording) {
      return 'Stop the recording before saving the voice moment.';
    }
    if (mode === 'voice' && !voiceUri) {
      return 'Record audio before saving a voice moment.';
    }
    return null;
  };

  const onSave = async () => {
    resetFeedback();
    const validationError = validateMoment();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const trimmedCaption = caption.trim();
      await addMoment({
        type: mode,
        content:
          trimmedCaption ||
          (mode === 'photo'
            ? `Photo moment captured ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : `Voice note recorded (${formatDuration(recordingDuration)})`),
        tags: tagsForSave,
        createdAt: new Date().toISOString(),
        mediaUri: activeMediaUri,
      });
      setCaption('');
      setTagInput('');
      setSelectedTags([]);
      setPhotoUri(null);
      setVoiceUri(null);
      setRecordingDuration(0);
      setMode('text');
      router.replace(TIMELINE_ROUTE);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save moment.');
    } finally {
      setIsSaving(false);
    }
  };

  const previewTitle = mode === 'photo' ? 'Photo moment' : mode === 'voice' ? 'Voice moment' : 'Text note';
  const primaryCaptureLabel =
    mode === 'photo' ? 'Open Camera' : mode === 'voice' ? (recording ? 'Stop Recording' : 'Start Recording') : 'Write Note';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.iconButton}>
            <Feather name="x" size={22} color={Colors.textMuted} />
          </Pressable>
          <Text style={styles.screenTitle}>Capture Moment</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset capture form"
            onPress={() => void resetDraft()}
            style={styles.iconButton}
          >
            <Feather name="refresh-cw" size={20} color={Colors.textMuted} />
          </Pressable>
        </View>

        <Text style={styles.headline}>What&apos;s the moment?</Text>
        <Text style={styles.subline}>Capture a note, photo, or voice memo and save it to your event timeline.</Text>

        <View style={styles.modeRow}>
          {MODE_OPTIONS.map((option) => {
            const isSelected = option.type === mode;
            return (
              <Pressable
                key={option.type}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => void changeMode(option.type)}
                style={[styles.modeButton, isSelected && styles.modeButtonSelected]}
              >
                <Feather name={option.icon} size={16} color={isSelected ? '#fff' : Colors.accent} />
                <Text style={[styles.modeLabel, isSelected && styles.modeLabelSelected]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.previewCard}>
          {mode === 'photo' && photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.photoPreview} resizeMode="cover" />
          ) : mode === 'voice' ? (
            <View style={styles.voicePreview}>
              <View style={[styles.recordDot, recording && styles.recordDotActive]} />
              <Text style={styles.previewTitle}>{recording ? 'Recording in progress' : voiceUri ? 'Voice note ready' : 'No recording yet'}</Text>
              <Text style={styles.previewMeta}>{formatDuration(recordingDuration)}</Text>
            </View>
          ) : (
            <View style={styles.textPreview}>
              <Feather name="edit-3" size={28} color={Colors.accent} />
              <Text style={styles.previewTitle}>{caption.trim() ? caption.trim() : 'Start typing below to capture a note.'}</Text>
            </View>
          )}
          <View style={styles.previewHeader}>
            <Text style={styles.previewHeaderText}>{previewTitle}</Text>
            {activeMediaUri ? (
              <Pressable accessibilityRole="button" onPress={() => void clearMedia()} style={styles.clearPill}>
                <Text style={styles.clearPillText}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primaryCaptureLabel}
          onPress={() => void onPrimaryCapture()}
          style={[styles.captureButtonOuter, recording && styles.captureButtonRecording]}
        >
          <View style={[styles.captureButtonInner, recording && styles.captureButtonInnerRecording]}>
            <Feather name={mode === 'text' ? 'edit-3' : mode === 'photo' ? 'camera' : recording ? 'square' : 'mic'} size={26} color="#fff" />
          </View>
        </Pressable>
        <Text style={styles.captureHint}>{primaryCaptureLabel}</Text>

        {mode === 'photo' ? (
          <View style={styles.actionRow}>
            <Button label="Take Photo" onPress={() => void takePhoto()} variant="secondary" style={styles.actionButton} />
            <Button label="Choose Photo" onPress={() => void pickPhoto()} variant="ghost" style={styles.actionButton} />
          </View>
        ) : null}

        <TextInput
          ref={captionInputRef}
          value={caption}
          onChangeText={(value) => {
            resetFeedback();
            setCaption(value);
          }}
          style={styles.captionInput}
          placeholder={mode === 'voice' ? 'Add context for this voice note...' : 'Add a caption or note...'}
          placeholderTextColor={Colors.textFaint}
          maxLength={400}
          multiline
          textAlignVertical="top"
        />
        <Text style={styles.counter}>{caption.length}/400</Text>

        <View style={styles.tagEditor}>
          <TextInput
            value={tagInput}
            onChangeText={setTagInput}
            onSubmitEditing={addTag}
            style={styles.tagInput}
            placeholder="Add a real tag"
            placeholderTextColor={Colors.textFaint}
            returnKeyType="done"
          />
          <Pressable accessibilityRole="button" onPress={addTag} style={styles.addTagButton}>
            <Feather name="plus" size={18} color="#fff" />
          </Pressable>
        </View>

        <View style={styles.tagsRow}>
          {tagsForSave.map((tag) => (
            <Pressable
              key={tag}
              accessibilityRole="button"
              onPress={() => removeTag(tag)}
              disabled={!selectedTags.includes(tag)}
              style={[styles.tag, !selectedTags.includes(tag) && styles.generatedTag]}
            >
              <Text style={styles.tagText}>#{tag}</Text>
              {selectedTags.includes(tag) ? <Feather name="x" size={12} color={Colors.textMuted} /> : null}
            </Pressable>
          ))}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {success ? <Text style={styles.success}>{success}</Text> : null}
        {isSaving ? <ActivityIndicator color={Colors.accent} /> : null}
        <Button label="Save Moment ✨" onPress={() => void onSave()} disabled={isSaving || Boolean(recording)} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: 120 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  iconButton: { width: 40, height: 40, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface },
  screenTitle: { ...Typography.heading, fontSize: 24 },
  headline: { ...Typography.heading, textAlign: 'center', fontSize: 36, marginTop: 4 },
  subline: { ...Typography.body, textAlign: 'center', color: Colors.textMuted, marginBottom: 10 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: Radius.full, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  modeButtonSelected: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  modeLabel: { ...Typography.label, color: Colors.accent },
  modeLabelSelected: { color: '#fff' },
  previewCard: { minHeight: 300, borderRadius: Radius.xl, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden', ...Shadow.card, marginBottom: 8 },
  previewHeader: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewHeaderText: { ...Typography.label, color: '#fff', backgroundColor: 'rgba(31,40,82,0.62)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.full, overflow: 'hidden' },
  clearPill: { backgroundColor: 'rgba(255,255,255,0.88)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.full },
  clearPillText: { ...Typography.label, color: Colors.danger },
  photoPreview: { width: '100%', height: 330 },
  voicePreview: { minHeight: 330, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: Colors.primaryLight },
  textPreview: { minHeight: 330, alignItems: 'center', justifyContent: 'center', gap: 14, padding: Spacing.lg, backgroundColor: Colors.tintedBackground },
  previewTitle: { ...Typography.heading, textAlign: 'center' },
  previewMeta: { ...Typography.largeTitle, color: Colors.accent },
  recordDot: { width: 18, height: 18, borderRadius: Radius.full, backgroundColor: Colors.textFaint },
  recordDotActive: { backgroundColor: Colors.danger },
  captureButtonOuter: { alignSelf: 'center', width: 82, height: 82, borderRadius: Radius.full, borderWidth: 4, borderColor: Colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: -4 },
  captureButtonRecording: { borderColor: Colors.danger },
  captureButtonInner: { width: 62, height: 62, borderRadius: Radius.full, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  captureButtonInnerRecording: { backgroundColor: Colors.danger },
  captureHint: { ...Typography.label, textAlign: 'center', color: Colors.textMuted },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionButton: { flex: 1 },
  captionInput: { minHeight: 96, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.xl, paddingHorizontal: 16, paddingVertical: 14, ...Typography.body },
  counter: { ...Typography.small, textAlign: 'right', marginTop: -4 },
  tagEditor: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  tagInput: { flex: 1, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 10, ...Typography.body },
  addTagButton: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.surfaceElevated, borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: Colors.border },
  generatedTag: { opacity: 0.72 },
  tagText: { ...Typography.caption, color: Colors.textMuted, fontWeight: '600' },
  error: { color: Colors.danger },
  success: { color: Colors.success },
});

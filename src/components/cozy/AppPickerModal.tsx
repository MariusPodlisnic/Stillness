import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Search, X } from 'lucide-react-native';

import { AppIconAvatar } from '@/components/cozy/AppIconAvatar';
import { CozyButton, CozyCard } from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { FREE_TIER_LIMITS } from '@/types/stillness';

export function AppPickerModal({
  visible,
  initialCategoryId,
  onClose,
}: {
  visible: boolean;
  initialCategoryId?: string;
  onClose: () => void;
}) {
  const { palette } = useCozyTheme();
  const { isPro, categories, apps, installedApps, saveAppRule, openPaywall } = useStillness();

  const [targetCategoryId, setTargetCategoryId] = useState(
    initialCategoryId ?? categories[0]?.id ?? 'cat-social'
  );
  const [search, setSearch] = useState('');
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);

  const activeCategoryId = categories.some((c) => c.id === targetCategoryId)
    ? targetCategoryId
    : (categories[0]?.id ?? 'cat-social');

  const remainingSlots = isPro ? 999 : Math.max(0, FREE_TIER_LIMITS.maxApps - apps.length);

  const availableApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tracked = new Set(apps.map((a) => a.packageName));
    return installedApps.filter((a) => {
      if (tracked.has(a.packageName)) return false;
      if (!q) return true;
      return a.appName.toLowerCase().includes(q);
    });
  }, [installedApps, apps, search]);

  const togglePackage = (pkg: string) => {
    void Haptics.selectionAsync();
    setSelectedPackages((prev) => {
      if (prev.includes(pkg)) return prev.filter((p) => p !== pkg);
      if (prev.length >= remainingSlots) {
        openPaywall('Block unlimited apps with Stillness Pro.');
        return prev;
      }
      return [...prev, pkg];
    });
  };

  const handleSave = async () => {
    for (const pkg of selectedPackages) {
      const info = installedApps.find((a) => a.packageName === pkg);
      if (!info) continue;
      await saveAppRule({
        id: `app-${info.packageName}`,
        packageName: info.packageName,
        appName: info.appName,
        categoryId: activeCategoryId,
        dailyLimitMinutes: null,
        enabled: true,
      });
    }
    setSelectedPackages([]);
    setSearch('');
    onClose();
  };

  const handleClose = () => {
    setSelectedPackages([]);
    setSearch('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.text }]}>Block Apps</Text>
            <Text style={[styles.sub, { color: palette.textMuted }]}>
              {isPro
                ? `${selectedPackages.length} selected`
                : `${selectedPackages.length}/${remainingSlots} free slots left`}
            </Text>
          </View>
          <Pressable
            onPress={handleClose}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSubtle }]}
          >
            <X size={18} color={palette.text} />
          </Pressable>
        </View>

        {/* Category Selector */}
        <View style={styles.catRow}>
          {categories.map((c) => {
            const active = c.id === activeCategoryId;
            return (
              <Pressable
                key={c.id}
                onPress={() => setTargetCategoryId(c.id)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primaryText : palette.text,
                    fontSize: 13,
                    fontWeight: '600',
                  }}
                >
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Search */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Search size={16} color={palette.textMuted} />
          <TextInput
            placeholder="Search apps..."
            placeholderTextColor={palette.textMuted}
            value={search}
            onChangeText={setSearch}
            style={{ flex: 1, color: palette.text, fontSize: 15 }}
          />
        </View>

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {availableApps.map((app) => {
            const checked = selectedPackages.includes(app.packageName);
            return (
              <Pressable key={app.packageName} onPress={() => togglePackage(app.packageName)}>
                <CozyCard
                  style={[
                    styles.appRow,
                    {
                      borderColor: checked ? palette.primary : palette.border,
                      borderWidth: checked ? 1.5 : 1,
                    },
                  ]}
                >
                  <AppIconAvatar appName={app.appName} iconUri={app.iconUri} size={36} />
                  <Text style={[styles.appName, { color: palette.text }]} numberOfLines={1}>
                    {app.appName}
                  </Text>
                  <View
                    style={[
                      styles.checkBox,
                      {
                        backgroundColor: checked ? palette.primary : palette.surfaceSubtle,
                        borderColor: checked ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    {checked ? <Check size={14} color={palette.primaryText} /> : null}
                  </View>
                </CozyCard>
              </Pressable>
            );
          })}
        </ScrollView>

        <CozyButton
          label={
            selectedPackages.length === 0
              ? 'Select apps to block'
              : `Block ${selectedPackages.length} ${selectedPackages.length === 1 ? 'App' : 'Apps'}`
          }
          disabled={selectedPackages.length === 0}
          onPress={() => void handleSave()}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  sub: {
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  list: {
    gap: 8,
    paddingBottom: 16,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  appName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import MealAmount from "../../../components/MealAmount";
import useDisplayStore from "../../../stores/useDisplayStore";
import { kcalBudget, sumKcal } from "../../../utils/kcal";
import {
  Text,
  View,
  Image,
  Alert,
  ActivityIndicator,
  Pressable,
  Linking,
  useWindowDimensions,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import React, { useRef, useState } from "react";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { colors } from "../../../constants/colors";
import { globalStyles } from "../../../constants/globalStyles";
import { spacing } from "../../../constants/spacing";
import {
  recipeDetailCopy,
  textStyles,
  typography,
} from "../../../constants/texts";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  analyzeFood,
  CORRECTION_MAX_LENGTH,
  DESCRIBE_MAX_LENGTH,
  type FoodAnalysis,
  type FoodInput,
} from "../../../services/foodAnalysis";
import LogMethodSwitch, { type LogMethod } from "../../../components/LogMethodSwitch";
import { trackMealLogged } from "../../../services/tracking";
import { maybeAskForStoreReview } from "../../../services/storeReview";
import { calculateFoodPoints, getFoodPointsReason } from "../../../services/dietPoints";
import PointsExplainer from "../../../components/PointsExplainer";
import { useEffect } from "react";
import PrimaryButtonComponent from "../../../components/PrimaryButtonComponent";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { analyticsEvents } from "../../../constants/analytics";

import * as Haptics from "expo-haptics";
import useTodayProgressStore from "../../../stores/useTodayProgressStore";
import useTodayDietStore from "../../../stores/useTodayDietStore";
import useUserStore from "../../../stores/useUserStore";
import { addToDiet } from "../../../services/firebase";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../../navigation/types";
import GoBackHeaderComponent from "../../../components/GoBackHeaderComponent";
import useToastStore from "../../../stores/useToastStore";
import { Ionicons } from "@expo/vector-icons";
import { formatNumber, ptsWord, slotForNow } from "../../../utils/goals";
import { SAMPLE_FOOD_BASE64 } from "../../../constants/sampleFoodBase64";

type Portion = "small" | "regular" | "large";

const PORTIONS: { key: Portion; label: string; multiplier: number }[] = [
  { key: "small", label: "Small", multiplier: 0.75 },
  { key: "regular", label: "Regular", multiplier: 1 },
  { key: "large", label: "Large", multiplier: 1.35 },
];

// Under det här visas "Is this X?" i stället för den neutrala rättelselänken
const LOW_CONFIDENCE = 0.7;

type PickedImage = {
  uri: string;
  base64: string;
  mimeType: string;
};

function mimeFromBase64(base64: string): string | null {
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  if (base64.startsWith("UklGR")) return "image/webp";
  return null;
}

function getResultHeadline(points: number): string {
  if (points <= 0) return "On the house";
  if (points <= 3) return "That's a steal";
  if (points <= 7) return "Looks tasty";
  return "Okay, that works";
}

const SCAN_DIM = "rgba(0,0,0,0.35)";
const SCAN_CORNER_SIZE = 28;
const SCAN_CORNER_THICKNESS = 4;

function ScanFrameCorner({
  top,
  left,
  right,
  bottom,
}: {
  top?: boolean;
  left?: boolean;
  right?: boolean;
  bottom?: boolean;
}) {
  return (
    <View
      style={{
        position: "absolute",
        width: SCAN_CORNER_SIZE,
        height: SCAN_CORNER_SIZE,
        top: top ? 0 : undefined,
        bottom: bottom ? 0 : undefined,
        left: left ? 0 : undefined,
        right: right ? 0 : undefined,
        borderColor: "#fff",
        borderTopWidth: top ? SCAN_CORNER_THICKNESS : 0,
        borderBottomWidth: bottom ? SCAN_CORNER_THICKNESS : 0,
        borderLeftWidth: left ? SCAN_CORNER_THICKNESS : 0,
        borderRightWidth: right ? SCAN_CORNER_THICKNESS : 0,
      }}
    />
  );
}

type SampleFood = { id: string; label: string; source: number };

// Exempelfoton för den som inte har mat framme (första dagens guide)
const SAMPLE_FOODS: SampleFood[] = [
  { id: "pizza", label: "Pizza", source: require("../../../assets/samples/pizza.jpg") },
  { id: "chocolate", label: "Chocolate", source: require("../../../assets/samples/chocolate.jpg") },
  { id: "donut", label: "Donut", source: require("../../../assets/samples/donut.jpg") },
  { id: "salad", label: "Salad", source: require("../../../assets/samples/salad.jpg") },
];

const SCANNING_COPY = [
  {
    title: "Let's see...",
    body: "If I can get these points right. Accuracy is my middle name. Allegedly.",
  },
  {
    title: "Squinting...",
    body: "Sauce, oil, or just a very confident drizzle?",
  },
  {
    title: "Doing the math",
    body: "Protein up. Fries have entered the chat.",
  },
  {
    title: "Almost there",
    body: "Not judging. Much.",
  },
];

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function uriToBase64(uri: string): Promise<string> {
  const response = await fetch(uri);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const ScanFoodScreen = () => {
  const cameraRef = useRef<CameraView>(null);
  const insets = useSafeAreaInsets();
  const displayMode = useDisplayStore((s) => s.displayMode);
  const { width: windowWidth } = useWindowDimensions();
  const [permission, requestPermission] = useCameraPermissions();
  const [image, setImage] = useState<PickedImage | null>(null);
  const [scanning, setScanning] = useState(false);
  const [takingPhoto, setTakingPhoto] = useState(false);
  const [scanCopyIndex, setScanCopyIndex] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [portion, setPortion] = useState<Portion>("regular");
  // Rättelse: användaren beskriver vad det egentligen är och AI:n tittar igen
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctedWith, setCorrectedWith] = useState<string | null>(null);
  const [slot] = useState(slotForNow());
  const { todayProgress, setTodayProgress } = useTodayProgressStore();
  const { todayDiet, setTodayDiet } = useTodayDietStore();
  const { user } = useUserStore();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, "ScanFoodScreen">>();
  // Foto eller text ("Describe"). Streckkod är en egen skärm men nås från samma väljare.
  const [method, setMethod] = useState<"photo" | "describe">(
    route.params?.mode === "describe" ? "describe" : "photo",
  );
  const [describeDraft, setDescribeDraft] = useState("");
  const [describeError, setDescribeError] = useState<string | null>(null);
  // Texten som gav nuvarande resultat (null = resultatet kommer från ett foto)
  const [describedText, setDescribedText] = useState<string | null>(null);
  // Från första dagens guide öppnas väljaren direkt
  const [samplePickerOpen, setSamplePickerOpen] = useState(route.params?.autoSample === true);
  const { showToast } = useToastStore();
  useEffect(() => {
    if (image && !result) {
      handleScanFood();
    }
  }, [image]);

  // Debug-only (-scanImage launch arg): load the image from disk instead of
  // the camera and run the normal scan. With -scanHold the image is instead
  // shown as a mocked camera feed and nothing is scanned.
  useEffect(() => {
    const debugPath = __DEV__ ? route.params?.debugImagePath : undefined;
    if (!debugPath || route.params?.debugHold) return;
    (async () => {
      try {
        const uri = debugPath.startsWith("file://")
          ? debugPath
          : `file://${debugPath}`;
        const base64 = await uriToBase64(uri);
        const mimeType = mimeFromBase64(base64);
        if (!mimeType) {
          Alert.alert("Invalid photo", "Debug image is not JPEG/PNG/GIF/WebP.");
          return;
        }
        clearScanState();
        setScanning(true);
        setImage({ uri, base64, mimeType });
      } catch (error) {
        console.error("debug scanImage failed", error);
      }
    })();
  }, []);

  // Första gången man scannar visas iOS-frågan direkt, utan skärm emellan.
  // Nekas den visas "Camera shy?"-skärmen med vägen till Inställningar.
  const askedCameraRef = useRef(false);
  useEffect(() => {
    if (permission?.status !== "undetermined") return;
    // Exempelfotot (eller ett redan valt foto) behöver ingen kamera: fråga först när kameran faktiskt visas
    if (askedCameraRef.current || samplePickerOpen || image || scanning || result || mockCameraFeed || method === "describe") return;
    askedCameraRef.current = true;
    void handleRequestCamera();
  }, [permission?.status, samplePickerOpen, image, scanning, result, method]);

  useEffect(() => {
    if (!scanning) {
      setScanCopyIndex(0);
      return;
    }

    const intervalId = setInterval(() => {
      setScanCopyIndex((index) => (index + 1) % SCANNING_COPY.length);
    }, 2200);

    return () => clearInterval(intervalId);
  }, [scanning]);

  const clearScanState = () => {
    setResult(null);
    setScanning(false);
    setPortion("regular");
    setCorrectionOpen(false);
    setCorrectionDraft("");
    setCorrecting(false);
    setCorrectionError(null);
    setCorrectedWith(null);
    setDescribedText(null);
  };

  const handleTakePhoto = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!cameraRef.current || takingPhoto) return;

    setTakingPhoto(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
      });
      if (!photo?.uri) {
        Alert.alert("Couldn't read the photo", "Try taking a new one.");
        return;
      }

      const base64 = await withTimeout(uriToBase64(photo.uri), 8000);
      const mimeType = mimeFromBase64(base64);
      if (!mimeType) {
        Alert.alert("Invalid photo", "Take a JPEG, PNG, GIF, or WebP.");
        return;
      }

      clearScanState();
      setScanning(true);
      setImage({
        uri: photo.uri,
        base64,
        mimeType,
      });
    } catch (error) {
      console.error(error);
      Alert.alert("Couldn't take photo", "Try taking a new one.");
    } finally {
      setTakingPhoto(false);
    }
  };

  // Exempelfoto för den som inte har mat framme under första dagens guide.
  // Går genom samma scanning som ett vanligt foto.
  const handleSamplePhoto = async (food: SampleFood) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (takingPhoto || scanning) return;
    setTakingPhoto(true);
    try {
      // Bundlade bilder går inte att läsa med fetch i release-builds, så base64 ligger i koden
      const base64 = SAMPLE_FOOD_BASE64[food.id];
      const mimeType = base64 ? mimeFromBase64(base64) : null;
      const uri = `data:${mimeType};base64,${base64}`;
      if (!mimeType) {
        Alert.alert("Couldn't load the sample", "Try another one or take a photo.");
        return;
      }
      trackMixpanelEvent(analyticsEvents.scanSampleUsed, { sample: food.id });
      setSamplePickerOpen(false);
      clearScanState();
      setScanning(true);
      setImage({ uri, base64, mimeType });
    } catch (error) {
      console.error(error);
      Alert.alert("Couldn't load the sample", "Try another one or take a photo.");
    } finally {
      setTakingPhoto(false);
    }
  };

  const handleScanFood = async () => {
    if (!image?.base64) {
      setScanning(false);
      Alert.alert("No photo", "Take a photo before scanning.");
      return;
    }

    const apiKey = process.env.EXPO_PUBLIC_OPENAI_API_KEY;
    
    if (!apiKey) {
      setScanning(false);
      Alert.alert("API key missing", "EXPO_PUBLIC_OPENAI_API_KEY is not set.");
      return;
    }

    setScanning(true);
    setResult(null);
    const scanStartedAt = Date.now();
    trackMixpanelEvent(analyticsEvents.scanStarted);

    try {
      const food = await analyzeFood(apiKey, {
        kind: "photo",
        image: { base64: image.base64, mimeType: image.mimeType },
      });
      if (!food?.isFood) {
        setImage(null);
        setResult(null);
        trackMixpanelEvent(analyticsEvents.scanFailed, {
          reason: "not_food",
          duration_ms: Date.now() - scanStartedAt,
        });
        Alert.alert("No meal found", "Take a new photo and try again.");
        return;
      }

      const obj = toResult(food);
      setResult(obj);
      trackMixpanelEvent(analyticsEvents.scanSucceeded, {
        points: obj.points,
        calories: obj.calories,
        confidence: obj.confidence,
        duration_ms: Date.now() - scanStartedAt,
      });
    } catch (error) {
      console.error(error);
      trackMixpanelEvent(analyticsEvents.scanFailed, {
        reason: "error",
        duration_ms: Date.now() - scanStartedAt,
      });
      setResult(null);
    } finally {
      setScanning(false);
    }
  };

  // Describe: användaren skriver vad den åt och får samma resultatkort som efter en skanning
  const handleDescribe = async () => {
    const text = describeDraft.trim().slice(0, DESCRIBE_MAX_LENGTH);
    if (!text || scanning) return;
    const apiKey = process.env.EXPO_PUBLIC_OPENAI_API_KEY;
    if (!apiKey) {
      Alert.alert("API key missing", "EXPO_PUBLIC_OPENAI_API_KEY is not set.");
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    clearScanState();
    setImage(null);
    setDescribeError(null);
    setScanning(true);
    const startedAt = Date.now();
    trackMixpanelEvent(analyticsEvents.describeStarted, { text_length: text.length });

    try {
      const food = await analyzeFood(apiKey, { kind: "text", text });
      if (!food?.isFood) {
        setDescribeError(
          "Hmm, I couldn't find a meal in that. Try naming the food, like \"chicken salad and an apple\".",
        );
        trackMixpanelEvent(analyticsEvents.describeFailed, {
          reason: "not_food",
          text,
          text_length: text.length,
          duration_ms: Date.now() - startedAt,
        });
        return;
      }

      const obj = toResult(food);
      setResult(obj);
      setDescribedText(text);
      trackMixpanelEvent(analyticsEvents.describeSucceeded, {
        text,
        text_length: text.length,
        name: obj.name,
        points: obj.points,
        calories: obj.calories,
        confidence: obj.confidence,
        duration_ms: Date.now() - startedAt,
      });
    } catch (error) {
      console.error(error);
      setDescribeError("Couldn't count that right now. Check your connection and try again.");
      trackMixpanelEvent(analyticsEvents.describeFailed, {
        reason: "error",
        text_length: text.length,
        duration_ms: Date.now() - startedAt,
      });
    } finally {
      setScanning(false);
    }
  };

  const switchMethod = (next: LogMethod) => {
    if (scanning || takingPhoto) return;
    trackMixpanelEvent(analyticsEvents.logMethodSwitched, { from: method, to: next });
    if (next === "barcode") {
      navigation.replace("BarcodeScanScreen", {
        source: "photo_scan",
        fromFirstDayGuide: route.params?.fromFirstDayGuide,
      });
      return;
    }
    setSamplePickerOpen(false);
    setDescribeError(null);
    setMethod(next);
  };

  // Tillbaka från ett textresultat: texten ligger kvar så att den kan ändras
  const backToDescribe = () => {
    setDescribeDraft(describedText ?? describeDraft);
    clearScanState();
  };

  const openCorrection = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCorrectionError(null);
    setCorrectionDraft(correctedWith ?? "");
    setCorrectionOpen(true);
    trackMixpanelEvent(analyticsEvents.scanCorrectionOpened, {
      points: result?.points,
      confidence: result?.confidence,
      low_confidence: isLowConfidence,
      already_corrected: !!correctedWith,
    });
  };

  const closeCorrection = () => {
    if (correcting) return;
    setCorrectionOpen(false);
    setCorrectionError(null);
  };

  // Samma bild skickas igen tillsammans med användarens beskrivning.
  // Misslyckas det ligger det gamla svaret kvar.
  const handleCorrection = async () => {
    const note = correctionDraft.trim().slice(0, CORRECTION_MAX_LENGTH);
    const apiKey = process.env.EXPO_PUBLIC_OPENAI_API_KEY;
    if (!note || correcting || !apiKey) return;
    let input: FoodInput;
    if (describedText) {
      input = { kind: "text", text: describedText, correction: note };
    } else if (image?.base64) {
      input = { kind: "photo", image: { base64: image.base64, mimeType: image.mimeType }, correction: note };
    } else {
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCorrecting(true);
    setCorrectionError(null);
    const startedAt = Date.now();
    const before = result;

    try {
      const food = await analyzeFood(apiKey, input);
      if (!food?.isFood) {
        setCorrectionError(
          describedText
            ? "Couldn't make that work. Try describing it differently."
            : "Couldn't make that work with the photo. Try describing it differently.",
        );
        trackMixpanelEvent(analyticsEvents.scanCorrectionFailed, {
          reason: "not_food",
          duration_ms: Date.now() - startedAt,
        });
        return;
      }

      const obj = toResult(food);
      setResult(obj);
      setCorrectedWith(note);
      setCorrectionOpen(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      trackMixpanelEvent(analyticsEvents.scanCorrected, {
        text: note,
        text_length: note.length,
        name_before: before?.name,
        name_after: obj.name,
        points_before: before?.points,
        points_after: obj.points,
        points_delta: Number(obj.points) - Number(before?.points),
        confidence_before: before?.confidence,
        confidence_after: obj.confidence,
        low_confidence: isLowConfidence,
        method: describedText ? "text" : "scan",
        duration_ms: Date.now() - startedAt,
      });
    } catch (error) {
      console.error(error);
      setCorrectionError("Couldn't update right now. Check your connection and try again.");
      trackMixpanelEvent(analyticsEvents.scanCorrectionFailed, {
        reason: "error",
        duration_ms: Date.now() - startedAt,
      });
    } finally {
      setCorrecting(false);
    }
  };

  const toResult = (food: FoodAnalysis) => {
    const pointInput = {
      calories: food.calories ?? 0,
      protein: food.protein ?? 0,
      fiber: food.fiber ?? 0,
      estimatedGrams: food.estimatedGrams ?? 0,
    };
    const points = calculateFoodPoints(pointInput);
    const confidence = Number(food?.confidence);
    const calories = Number(food?.calories);
    return {
      points,
      calories: Number.isFinite(calories) && calories >= 0 ? Math.round(calories) : undefined,
      name: food?.name,
      description: food?.description,
      confidence: Number.isFinite(confidence) ? confidence : undefined,
      pointsReason: getFoodPointsReason(pointInput),
    };
  };

  const isLowConfidence =
    typeof result?.confidence === "number" && result.confidence < LOW_CONFIDENCE;

  const handleRemovePhoto = () => {
    setImage(null);
    clearScanState();
  };

  const mockCameraFeed =
    __DEV__ && route.params?.debugHold ? route.params?.debugImagePath : undefined;

  const handleRequestCamera = async () => {
    const response = await requestPermission();
    trackMixpanelEvent(analyticsEvents.cameraPermissionResult, {
      result: response?.granted ? "granted" : "denied",
    });
  };

  const openManualEntry = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("ManualFoodScreen", {
      fromFirstDayGuide: route.params?.fromFirstDayGuide,
    });
  };

  const renderManualLink = (label = "Add it manually instead") => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={openManualEntry}
      style={{ alignItems: "center", paddingVertical: spacing.md }}
    >
      <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: colors.goals.muted }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderCamera = () => {
    // Svart bakgrund medan iOS-frågan visas, så "Camera shy?" inte blinkar förbi
    if (!mockCameraFeed && (!permission || permission.status === "undetermined")) {
      return <View style={{ flex: 1, backgroundColor: "#000" }} />;
    }

    if (!mockCameraFeed && !permission?.granted) {
      const canAskAgain = permission?.canAskAgain !== false;

      return (
        <View
          style={{
            flex: 1,
            paddingTop: insets.top + spacing.md,
            paddingBottom: insets.bottom + spacing.md,
            paddingHorizontal: spacing.md,
          }}
        >
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: spacing.md,
            }}
          >
            <Image
              source={require("../../../assets/mascot/camera.png")}
              style={{
                width: 300,
                height: 300,
              }}
              resizeMode="contain"
            />
            <Text
              style={{
                ...typography.headline,
                color: colors.text.primary,
                textAlign: "center",
              }}
            >
              Camera shy?
            </Text>
            <Text
              style={{
                ...textStyles.secondary,
                textAlign: "center",
                maxWidth: 260,
              }}
            >
              Let me peek at your plate so I can guess the {displayMode === "kcal" ? "calories" : "points"}. I won't
              judge. Much.
            </Text>
          </View>
          <PrimaryButtonComponent
            title={canAskAgain ? "Alright, take a look" : "Fine, open Settings"}
            onPress={
              canAskAgain ? handleRequestCamera : () => Linking.openSettings()
            }
          />
          {renderSecondaryButton("Describe it instead", "create-outline", () =>
            switchMethod("describe"),
          )}
          {route.params?.fromFirstDayGuide ? (
            renderSecondaryButton(
              "No food nearby? Pick a sample photo",
              "images-outline",
              () => setSamplePickerOpen(true),
            )
          ) : null}
        </View>
      );
    }

    return (
      <View style={{ flex: 1, backgroundColor: "#17151D" }}>
        {mockCameraFeed ? (
          <Image
            source={{ uri: `file://${mockCameraFeed.replace(/^file:\/\//, "")}` }}
            style={{ flex: 1 }}
            resizeMode="cover"
          />
        ) : (
          <CameraView
            ref={cameraRef}
            style={{ flex: 1 }}
            facing="back"
            mode="picture"
          />
        )}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
          }}
        >
          <View style={{ flex: 1, backgroundColor: SCAN_DIM }} />
          <View style={{ flexDirection: "row" }}>
            <View style={{ width: "9%", backgroundColor: SCAN_DIM }} />
            <View style={{ width: "82%", aspectRatio: 1 }}>
              <ScanFrameCorner top left />
              <ScanFrameCorner top right />
              <ScanFrameCorner bottom left />
              <ScanFrameCorner bottom right />
            </View>
            <View style={{ width: "9%", backgroundColor: SCAN_DIM }} />
          </View>
          <View
            style={{
              flex: 1,
              backgroundColor: SCAN_DIM,
              alignItems: "center",
              paddingTop: spacing.md,
            }}
          >
            <Text
              style={{
                ...typography.body,
                fontSize: 15,
                color: "rgba(255,255,255,0.78)",
                textAlign: "center",
              }}
            >
              Fit the whole plate in the frame
            </Text>
          </View>
          <View
            style={{
              height: insets.bottom + spacing.lg + 80 + spacing.md + 44,
              backgroundColor: SCAN_DIM,
            }}
          />
        </View>
        <View
          style={{
            position: "absolute",
            top: spacing.md,
            left: 20,
            right: 20,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              navigation.goBack();
            }}
            accessibilityLabel="Close camera"
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: "rgba(255,255,255,0.14)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="close" size={22} color="#fff" />
          </Pressable>
          <View
            style={{
              paddingVertical: spacing.sm,
              paddingHorizontal: 14,
              borderRadius: 24,
              backgroundColor: "rgba(255,255,255,0.14)",
            }}
          >
            <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: "#fff" }}>
              {slot}
            </Text>
          </View>
          <View style={{ width: 44 }} />
        </View>
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: insets.bottom + spacing.lg,
            alignItems: "center",
          }}
        >
          <View style={{ marginBottom: spacing.md }}>
            <LogMethodSwitch value="photo" onChange={switchMethod} disabled={takingPhoto} />
          </View>
          <Pressable onPress={handleTakePhoto} disabled={takingPhoto} accessibilityLabel="Take photo">
            <View
              style={{
                width: 80,
                height: 80,
                borderRadius: 40,
                borderWidth: 4,
                borderColor: "white",
                alignItems: "center",
                justifyContent: "center",
                opacity: takingPhoto ? 0.6 : 1,
              }}
            >
              <View
                style={{
                  width: 62,
                  height: 62,
                  borderRadius: 31,
                  backgroundColor: "white",
                }}
              />
            </View>
          </Pressable>
          {route.params?.fromFirstDayGuide ? (
            <Pressable
              onPress={() => setSamplePickerOpen(true)}
              disabled={takingPhoto}
              style={{
                marginTop: spacing.md,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingVertical: 12,
                paddingHorizontal: 18,
                borderRadius: 24,
                backgroundColor: "rgba(255,255,255,0.16)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.3)",
              }}
            >
              <Ionicons name="images-outline" size={18} color="#fff" />
              <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: "#fff" }}>
                No food nearby? Pick a sample photo
              </Text>
            </Pressable>
          ) : null}
        </View>
        {takingPhoto ? (
          <View
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(0,0,0,0.25)",
            }}
          >
            <ActivityIndicator color="#fff" />
          </View>
        ) : null}
      </View>
    );
  };

  const renderScanning = () => {
    const copy = SCANNING_COPY[scanCopyIndex] ?? SCANNING_COPY[0];
    const copyBody = displayMode === "kcal" ? copy.body.replace("points", "calories") : copy.body;

    return (
      <View
        style={{
          flex: 1,
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.md,
          paddingHorizontal: spacing.md,
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.lg,
        }}
      >
        <View
          style={{
            width: 228,
            minHeight: method === "describe" && !image ? undefined : 232,
            marginBottom: spacing.sm,
            alignItems: method === "describe" && !image ? "center" : undefined,
          }}
        >
          {method === "describe" && !image ? (
            <View
              style={{
                width: 228,
                minHeight: 120,
                justifyContent: "center",
                padding: 20,
                borderRadius: spacing.borderRadius * 2,
                backgroundColor: colors.ui.white,
                ...globalStyles.shadow,
                shadowOpacity: 0.06,
              }}
            >
              <Text
                numberOfLines={6}
                style={{ ...typography.bodySemiBold, fontSize: 17, lineHeight: 24, color: colors.text.primary }}
              >
                “{describeDraft.trim()}”
              </Text>
            </View>
          ) : image?.uri ? (
            <Image
              source={{ uri: image.uri }}
              style={{
                width: 200,
                height: 200,
                borderRadius: spacing.borderRadius * 2,
                backgroundColor: colors.ui.componentBackground,
              }}
            />
          ) : (
            <View
              style={{
                width: 200,
                height: 200,
                borderRadius: spacing.borderRadius * 2,
                backgroundColor: colors.ui.secondaryBackground,
              }}
            />
          )}
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingVertical: 14,
            paddingHorizontal: spacing.md,
            borderRadius: 16,
            backgroundColor: colors.goals.dark,
          }}
        >
          <MotiView
            from={{ opacity: 0.4 }}
            animate={{ opacity: 1 }}
            transition={{ type: "timing", duration: 700, loop: true, reduceMotion: ReduceMotion.Never }}
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: colors.goals.eatRing,
            }}
          />
          <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: "#fff" }}>
            {method === "describe" && !image ? "Reading your meal…" : "Reading your plate…"}
          </Text>
        </View>

        <MotiView
          key={scanCopyIndex}
          from={{ opacity: 0, translateY: 6 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{
            type: "timing",
            duration: 280,
            reduceMotion: ReduceMotion.Never,
          }}
          style={{
            alignItems: "center",
            gap: spacing.sm,
          }}
        >
          <Text
            style={{
              ...typography.headline,
              color: colors.text.primary,
              textAlign: "center",
            }}
          >
            {copy.title}
          </Text>
          <Text
            style={{
              ...textStyles.secondary,
              textAlign: "center",
              maxWidth: 260,
            }}
          >
            {copyBody}
          </Text>
        </MotiView>
      </View>
    );
  };

  const renderNoResult = () => {
    return (
      <View
        style={{
          flex: 1,
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.md,
          paddingHorizontal: spacing.md,
        }}
      >
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.md,
          }}
        >
          {!result && (
            <Image
              source={require("../../../assets/mascot/noFood.png")}
              style={{
                width: 300,
                height: 300,
              }}
              resizeMode="contain"
            />
          )}

          <Text
            style={{
              ...typography.headline,
              color: colors.text.primary,
              textAlign: "center",
            }}
          >
            No meal found
          </Text>
          <Text
            style={{
              ...textStyles.secondary,
              textAlign: "center",
              maxWidth: 260,
            }}
          >
            Take a new photo and try again.
          </Text>
        </View>

        <PrimaryButtonComponent
          title="Scan again"
          onPress={handleRemovePhoto}
        />
        {renderSecondaryButton("Describe it instead", "create-outline", () => {
          handleRemovePhoto();
          switchMethod("describe");
        })}
        {renderManualLink()}
      </View>
    );
  };

  const getPortionPoints = () => {
    const base = Number(result?.points);
    if (!Number.isFinite(base)) return result?.points;
    const multiplier = PORTIONS.find((p) => p.key === portion)?.multiplier ?? 1;
    return Math.max(0, Math.round(base * multiplier));
  };

  // Kcal skalas med samma portionsfaktor som poängen
  const getPortionCalories = (): number | undefined => {
    const base = Number(result?.calories);
    if (!Number.isFinite(base) || base < 0) return undefined;
    const multiplier = PORTIONS.find((p) => p.key === portion)?.multiplier ?? 1;
    return Math.round(base * multiplier);
  };

  const handleAddToDiet = async () => {
    if (correcting) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const portionPoints = getPortionPoints();
    const portionCalories = getPortionCalories();

    const payload = {
      id: "5",
      type: describedText ? "described" : "scanned",
      title: result.name,
      points: portionPoints,
      ...(portionCalories !== undefined ? { calories: portionCalories } : {}),
    };



    setTodayProgress({
      ...todayProgress,
      points: {
        ...todayProgress.points,
        used: todayProgress.points.used + parseInt(portionPoints),
      },
    });

    try {
      if (describedText) {
        trackMealLogged({ method: "text", points: Number(portionPoints), slot, corrected: !!correctedWith });
      } else {
        trackMixpanelEvent(analyticsEvents.dietScanAdded, { food: result?.name });
        trackMealLogged({ method: "scan", points: Number(portionPoints), slot, corrected: !!correctedWith });
      }
      setTodayDiet([...todayDiet, payload]);
      addToDiet(user?.email, payload);
      showToast(
        displayMode === "kcal"
          ? `${slot} added · ${portionCalories ?? "–"} kcal`
          : `${slot} added · ${portionPoints} ${ptsWord(Number(portionPoints))}`,
      );
      void maybeAskForStoreReview("meal_logged");
      if (route.params?.fromFirstDayGuide) {
        navigation.navigate("FirstDayGuide", { mealLogged: true });
      } else {
        navigation.popTo("MainNavigator");
      }
    } catch (error) {
      console.error(error);
    } finally {
      setScanning(false);
    }
  };

  // Diskret rad under namnet. Vid låg säkerhet blir den en fråga.
  const renderCorrection = () => {
    if (correctionOpen) {
      const canSend = correctionDraft.trim().length > 0 && !correcting;
      return (
        <View style={{ marginTop: 12, gap: 10 }}>
          <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: colors.text.primary }}>
            What is it really?
          </Text>
          <TextInput
            value={correctionDraft}
            onChangeText={setCorrectionDraft}
            placeholder="e.g. it's garlic sauce, not béarnaise"
            placeholderTextColor={colors.goals.muted}
            autoFocus
            multiline
            maxLength={CORRECTION_MAX_LENGTH}
            editable={!correcting}
            returnKeyType="done"
            blurOnSubmit
            onSubmitEditing={() => canSend && handleCorrection()}
            accessibilityLabel="Describe the food"
            style={{
              ...typography.body,
              fontSize: 16,
              lineHeight: 22,
              color: colors.text.primary,
              minHeight: 72,
              maxHeight: 120,
              paddingHorizontal: 14,
              paddingTop: 12,
              paddingBottom: 12,
              borderRadius: 14,
              backgroundColor: "#F2F2F4",
              textAlignVertical: "top",
            }}
          />
          {correctionError ? (
            <Text style={{ ...typography.small, fontSize: 13, color: colors.goals.over }}>
              {correctionError}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={closeCorrection}
              disabled={correcting}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#F2F2F4",
              }}
            >
              <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: colors.goals.muted }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleCorrection}
              disabled={!canSend}
              accessibilityState={{ disabled: !canSend, busy: correcting }}
              style={{
                flex: 2,
                height: 44,
                borderRadius: 12,
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.text.primary,
                opacity: canSend || correcting ? 1 : 0.35,
              }}
            >
              {correcting ? <ActivityIndicator size="small" color={colors.ui.white} /> : null}
              <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: colors.ui.white }}>
                {correcting ? "Taking another look…" : "Update"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (correctedWith) {
      return (
        <Pressable
          onPress={openCorrection}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Updated with your note. Edit note"
          style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          <Ionicons name="checkmark-circle" size={16} color={colors.goals.eat} />
          <Text style={{ ...typography.small, fontSize: 14, color: colors.goals.muted }}>
            Updated with your note ·{" "}
            <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.text.primary }}>Edit</Text>
          </Text>
        </Pressable>
      );
    }

    return (
      <Pressable
        onPress={openCorrection}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Not quite right? Tell Kudoo what it is"
        style={{ marginTop: 6 }}
      >
        <Text style={{ ...typography.small, fontSize: 14, color: colors.goals.muted }}>
          {isLowConfidence ? "Is this right? " : "Not quite? "}
          <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.text.primary }}>
            Tell Kudoo what it is
          </Text>
        </Text>
      </Pressable>
    );
  };

  const renderResult = () => {
    const portionPoints = getPortionPoints();
    const points = Number(portionPoints);
    const pointsFinite = Number.isFinite(points);
    const headline = pointsFinite ? getResultHeadline(points) : "Looks tasty";
    const total = todayProgress?.points?.total ?? 0;
    const used = todayProgress?.points?.used ?? 0;
    const mealKcal = getPortionCalories();
    // Läge "kcal": budget och kvar räknas i kcal (budget = poäng × 100)
    const kcalMode = displayMode === "kcal";
    const leftAfter = kcalMode
      ? kcalBudget(total) - sumKcal(todayDiet) - (mealKcal ?? 0)
      : total - used - (pointsFinite ? points : 0);
    const overAfter = leftAfter < 0;
    const cheer = overAfter
      ? "Logged. Honest days count too, and tomorrow starts fresh."
      : `${headline}. ${result?.description ?? ""}`.trim();

    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingTop: spacing.md,
            paddingHorizontal: 20,
            paddingBottom: spacing.lg,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (describedText) backToDescribe();
                else handleRemovePhoto();
              }}
              accessibilityLabel={describedText ? "Edit description" : "Retake photo"}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: colors.ui.white,
                alignItems: "center",
                justifyContent: "center",
                ...globalStyles.shadow,
                shadowOpacity: 0.06,
              }}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text.primary} />
            </Pressable>
            <Text style={{ ...typography.cardTitle, fontSize: 17, color: colors.text.primary }}>{slot}</Text>
            <View style={{ width: 44 }} />
          </View>

          <MotiView
            from={{ opacity: 0, translateY: 12, scale: 0.98 }}
            animate={{ opacity: 1, translateY: 0, scale: 1 }}
            transition={{ type: "timing", duration: 420, reduceMotion: ReduceMotion.Never }}
            style={{
              marginTop: 18,
              backgroundColor: colors.ui.white,
              borderRadius: 24,
              padding: 20,
              ...globalStyles.shadow,
              shadowOpacity: 0.06,
            }}
          >
            <View style={{ gap: 14 }}>
              {describedText ? (
                <View style={{ flexDirection: "row", gap: 8, padding: 14, borderRadius: 16, backgroundColor: "#F2F2F4" }}>
                  <Ionicons name="create-outline" size={18} color={colors.goals.muted} style={{ marginTop: 2 }} />
                  <Text style={{ flex: 1, ...typography.body, fontSize: 15, lineHeight: 21, color: colors.text.primary }}>
                    {describedText}
                  </Text>
                </View>
              ) : image?.uri ? (
                <Image
                  source={{ uri: image.uri }}
                  style={{ width: "100%", aspectRatio: 1, borderRadius: 16, backgroundColor: colors.ui.secondaryBackground }}
                  resizeMode="cover"
                />
              ) : null}
              <View>
                <Text style={{ ...typography.cardTitle, fontSize: 17, lineHeight: 22, color: colors.text.primary }}>
                  {result?.name}
                </Text>
                {renderCorrection()}
              </View>
            </View>

            <View style={{ marginTop: 20, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
              <MealAmount
                points={pointsFinite ? points : portionPoints}
                calories={getPortionCalories()}
                caption="this meal"
              />
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ ...typography.displayNumeric, fontSize: 34, lineHeight: 40, color: overAfter ? colors.goals.over : colors.text.primary }}>
                  {formatNumber(overAfter ? -leftAfter : leftAfter)}
                  {kcalMode ? <Text style={{ ...typography.cardTitle, fontSize: 15 }}> kcal</Text> : null}
                </Text>
                <Text style={{ ...typography.body, fontSize: 15, color: colors.goals.muted }}>
                  {overAfter ? "over today" : "left today"}
                </Text>
              </View>
            </View>

            {pointsFinite ? (
              <PointsExplainer points={points} reason={result?.pointsReason} source={describedText ? "text" : "photo"} />
            ) : null}

            <View
              style={{
                marginTop: 18,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingVertical: 10,
                paddingRight: 12,
                paddingLeft: 6,
                borderRadius: 14,
                backgroundColor: colors.goals.eatSoft,
              }}
            >
              <Image
                source={require("../../../assets/mascot/logging.png")}
                resizeMode="contain"
                style={{ width: 52, height: 52 }}
              />
              <Text style={{ flex: 1, ...typography.bodySemiBold, fontSize: 15, lineHeight: 21, color: colors.goals.eatSoftText }}>
                {cheer}
              </Text>
            </View>
          </MotiView>

          <View
            style={{
              marginTop: 12,
              backgroundColor: colors.ui.white,
              borderRadius: 24,
              padding: spacing.md,
              ...globalStyles.shadow,
              shadowOpacity: 0.04,
            }}
          >
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Portion size"
              style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: "#F2F2F4" }}
            >
              {PORTIONS.map((p) => {
                const on = portion === p.key;
                return (
                  <Pressable
                    key={p.key}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setPortion(p.key);
                    }}
                    style={{
                      flex: 1,
                      height: 40,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: on ? colors.ui.white : "transparent",
                      shadowColor: colors.goals.dark,
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: on ? 0.14 : 0,
                      shadowRadius: 3,
                      elevation: on ? 2 : 0,
                    }}
                  >
                    <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: on ? colors.text.primary : colors.goals.muted }}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ ...typography.small, fontSize: 13, color: colors.goals.muted, marginTop: 10 }}>
              Not quite right? Change the portion size.
            </Text>
          </View>
        </ScrollView>
        <View style={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: insets.bottom + spacing.sm }}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleAddToDiet}
            disabled={correcting}
            style={{
              height: 58,
              borderRadius: 14,
              opacity: correcting ? 0.5 : 1,
              backgroundColor: colors.goals.eat,
              alignItems: "center",
              justifyContent: "center",
              shadowColor: colors.goals.eat,
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.28,
              shadowRadius: 10,
              elevation: 6,
            }}
          >
            <Text style={{ ...typography.button, fontSize: 18, color: colors.ui.white }}>
              Add to {slot.toLowerCase()}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    );
  };

  const renderDescribe = () => {
    const canSend = describeDraft.trim().length > 0;
    return (
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: spacing.md, paddingBottom: spacing.md }}
        >
          <View style={{ alignItems: "center", marginTop: spacing.xs }}>
            <LogMethodSwitch value="describe" onChange={switchMethod} variant="light" />
          </View>
          <Text style={{ ...typography.headline, color: colors.text.primary, marginTop: spacing.lg }}>
            What did you eat?
          </Text>
          <Text style={{ ...textStyles.secondary, marginTop: spacing.xs }}>
            Write it like you'd text a friend. I'll work out the {displayMode === "kcal" ? "calories" : "points"}.
          </Text>
          <TextInput
            value={describeDraft}
            onChangeText={(t) => {
              setDescribeDraft(t);
              if (describeError) setDescribeError(null);
            }}
            placeholder="e.g. 2 eggs on toast and a latte"
            placeholderTextColor={colors.goals.muted}
            autoFocus={!describeDraft}
            multiline
            maxLength={DESCRIBE_MAX_LENGTH}
            returnKeyType="done"
            blurOnSubmit
            onSubmitEditing={() => canSend && handleDescribe()}
            accessibilityLabel="Describe what you ate"
            style={{
              ...typography.body,
              fontSize: 17,
              lineHeight: 24,
              color: colors.text.primary,
              marginTop: spacing.md,
              minHeight: 120,
              maxHeight: 200,
              paddingHorizontal: 16,
              paddingTop: 14,
              paddingBottom: 14,
              borderRadius: 16,
              backgroundColor: colors.ui.white,
              borderWidth: 1,
              borderColor: describeError ? colors.goals.over : colors.ui.cardBorder,
              textAlignVertical: "top",
            }}
          />
          {describeError ? (
            <Text style={{ ...typography.small, fontSize: 14, lineHeight: 20, color: colors.goals.over, marginTop: spacing.sm }}>
              {describeError}
            </Text>
          ) : (
            <Text style={{ ...typography.small, fontSize: 13, color: colors.goals.muted, marginTop: spacing.sm }}>
              Amounts help, like "a large latte" or "half a pizza".
            </Text>
          )}
          <View style={{ flex: 1, minHeight: spacing.lg }} />
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleDescribe}
            disabled={!canSend}
            accessibilityState={{ disabled: !canSend }}
            style={{
              height: 58,
              borderRadius: 14,
              backgroundColor: colors.goals.eat,
              opacity: canSend ? 1 : 0.4,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ ...typography.button, fontSize: 18, color: colors.ui.white }}>
              {displayMode === "kcal" ? "Count the calories" : "Count the points"}
            </Text>
          </TouchableOpacity>
          {renderManualLink("Know the calories? Enter manually")}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  };

  // Vit sekundärknapp med tunn kant och mjuk skugga (samma stil som i första dagens guide)
  const renderSecondaryButton = (
    label: string,
    icon: React.ComponentProps<typeof Ionicons>["name"],
    onPress: () => void,
  ) => (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={{
        marginTop: spacing.sm,
        height: 54,
        borderRadius: 14,
        backgroundColor: colors.ui.componentBackground,
        borderWidth: 1,
        borderColor: colors.ui.cardBorder,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        shadowColor: colors.ui.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 2,
      }}
    >
      <Ionicons name={icon} size={20} color={colors.ui.primary} />
      <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.text.primary }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  // Två rutor per rad, med fast storlek så att stora fotofiler inte styr layouten
  const sampleTile = Math.floor((windowWidth - spacing.md * 3) / 2);

  const renderSamplePicker = () => (
    <View
      style={{
        flex: 1,
        paddingHorizontal: spacing.md,
        paddingBottom: insets.bottom + spacing.md,
      }}
    >
      <View style={{ alignItems: "center", gap: spacing.xs, marginTop: spacing.sm }}>
        <Text style={{ ...typography.headline, color: colors.text.primary, textAlign: "center" }}>
          Pick something to scan
        </Text>
        <Text style={{ ...textStyles.secondary, textAlign: "center", maxWidth: 280 }}>
          We'll count the {displayMode === "kcal" ? "calories" : "points"}, just like with your own meal.
        </Text>
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: spacing.md,
          marginTop: spacing.lg,
        }}
      >
        {SAMPLE_FOODS.map((food) => (
          <Pressable
            key={food.id}
            onPress={() => handleSamplePhoto(food)}
            disabled={takingPhoto}
            style={{ width: sampleTile, opacity: takingPhoto ? 0.6 : 1 }}
          >
            <Image
              source={food.source}
              style={{ width: sampleTile, height: sampleTile, borderRadius: 16 }}
              resizeMode="cover"
            />
            <Text
              style={{
                ...typography.bodySemiBold,
                fontSize: 16,
                color: colors.text.primary,
                textAlign: "center",
                marginTop: spacing.xs,
              }}
            >
              {food.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      {renderSecondaryButton("Use the camera instead", "camera-outline", () =>
        setSamplePickerOpen(false),
      )}
    </View>
  );

  const showSamplePicker = samplePickerOpen && !scanning && !image;

  const showDefaultHeader =
    scanning ||
    (method === "describe" && !result) ||
    showSamplePicker ||
    (image && !result) ||
    (!image && !result && !permission?.granted && !mockCameraFeed);

  return (
    <View style={{ flex: 1, backgroundColor: colors.ui.background }}>
      {showDefaultHeader ? (
        <View style={{ paddingHorizontal: spacing.md }}>
          <GoBackHeaderComponent title="" />
        </View>
      ) : null}
      {scanning
        ? renderScanning()
        : result
          ? renderResult()
          : image
            ? renderNoResult()
            : method === "describe"
              ? renderDescribe()
              : showSamplePicker
                ? renderSamplePicker()
                : renderCamera()}
    </View>
  );
};

export default ScanFoodScreen;

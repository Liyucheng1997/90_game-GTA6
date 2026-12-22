#include "MirageHUD.h"
#include "MirageAudio.h"
#include "MirageCar.h"
#include "MirageCity.h"
#include "MirageFX.h"
#include "MirageHuman.h"
#include "MirageLaw.h"
#include "MiragePC.h"
#include "MirageStory.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"
#include "Styling/CoreStyle.h"

static const FLinearColor Ink(.96f, .95f, .91f), Coral(1.f, .36f, .22f), Sea(.22f, .86f, .80f), Sand(1.f, .74f, .40f), Dark(.012f, .022f, .030f);
static FLinearColor A_(FLinearColor C, float A) { C.A *= A; return C; }

void SMirageHud::Construct(const FArguments& A)
{
	PC = A._PC; SetVisibility(EVisibility::HitTestInvisible); SetCanTick(false); ForceVolatile(true); White = *FCoreStyle::Get().GetBrush("WhiteBrush"); if (PC.IsValid() && PC->MapTex) { MapB.SetResourceObject(PC->MapTex); MapB.ImageSize = FVector2D(2048, 2048); MapB.DrawAs = ESlateBrushDrawType::Image; }
}
static FSlateFontInfo Font(float S, bool B, float Tr) { FSlateFontInfo F = FCoreStyle::GetDefaultFontStyle(B ? "Bold" : "Regular", FMath::Max(1, FMath::RoundToInt(S * .75f))); F.LetterSpacing = FMath::RoundToInt(Tr); return F; }
FVector2f SMirageHud::Measure(const FP& P, const FString& S, float Z, bool B, float T) const { return FVector2f(FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(S, Font(Z * P.K, B, T))) / P.K; }
void SMirageHud::Text(FP& P, const FString& S, FVector2f At, float Z, FLinearColor C, float Ax, bool B, float T) const
{
	if (S.IsEmpty() || C.A < .01f) return; const FSlateFontInfo F = Font(Z * P.K, B, T); FVector2f A = At * P.K; if (Ax != 0) A.X -= FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(S, F).X * Ax; const float O = FMath::Max(1.f, Z * P.K * .045f);
	FSlateDrawElement::MakeText(P.O, P.L, P.G.ToPaintGeometry(P.G.GetLocalSize(), FSlateLayoutTransform(A + FVector2f(O, O))), S, F, ESlateDrawEffect::None, FLinearColor(0, .01f, .015f, .62f * C.A)); FSlateDrawElement::MakeText(P.O, P.L + 1, P.G.ToPaintGeometry(P.G.GetLocalSize(), FSlateLayoutTransform(A)), S, F, ESlateDrawEffect::None, C); P.L += 2;
}
void SMirageHud::Rect(FP& P, FVector2f A, FVector2f S, FLinearColor C) const { FSlateDrawElement::MakeBox(P.O, P.L++, P.G.ToPaintGeometry(S * P.K, FSlateLayoutTransform(A * P.K)), &White, ESlateDrawEffect::None, C); }
void SMirageHud::Poly(FP& P, const TArray<FVector2f>& V, FLinearColor C) const
{
	if (V.Num() < 3) return; TArray<FSlateVertex> X; TArray<SlateIndex> I; const FSlateRenderTransform T = P.G.ToPaintGeometry().GetAccumulatedRenderTransform(); const FColor Q = C.ToFColor(true); for (const FVector2f& v : V) X.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(T, v * P.K, FVector2f(.5f, .5f), Q)); for (int32 i = 1; i + 1 < V.Num(); ++i) { I.Add(0); I.Add(i); I.Add(i + 1); } FSlateDrawElement::MakeCustomVerts(P.O, P.L++, FSlateApplication::Get().GetRenderer()->GetResourceHandle(White), X, I, nullptr, 0, 0);
}
void SMirageHud::Arc(FP& P, FVector2f C, float R0, float R1, float A0, float A1, FLinearColor Col) const
{
	if (Col.A < .005f || FMath::Abs(A1 - A0) < .1f) return; const int32 N = FMath::Max(3, int32(FMath::Abs(A1 - A0) / 5)); TArray<FSlateVertex> X; TArray<SlateIndex> I; const FSlateRenderTransform T = P.G.ToPaintGeometry().GetAccumulatedRenderTransform(); const FColor Q = Col.ToFColor(true); FColor Q0 = Q; Q0.A = 0; const float Rr[4] = { R0 - .8f, R0, R1, R1 + .8f };
	for (int32 i = 0; i <= N; ++i) { const float a = FMath::DegreesToRadians(FMath::Lerp(A0, A1, float(i) / N)); const FVector2f D(FMath::Cos(a), FMath::Sin(a)); for (int32 k = 0; k < 4; ++k) X.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(T, (C + D * FMath::Max(0.f, Rr[k])) * P.K, FVector2f(.5f, .5f), k == 0 || k == 3 ? Q0 : Q)); if (i) { const int32 b = (i - 1) * 4; for (int32 k = 0; k < 3; ++k) for (int32 q : { b + k, b + k + 1, b + k + 4, b + k + 4, b + k + 1, b + k + 5 }) I.Add(q); } } FSlateDrawElement::MakeCustomVerts(P.O, P.L++, FSlateApplication::Get().GetRenderer()->GetResourceHandle(White), X, I, nullptr, 0, 0);
}
void SMirageHud::Line(FP& P, const TArray<FVector2f>& V, float W, FLinearColor C) const { if (V.Num() < 2) return; TArray<FVector2f> S; for (const FVector2f& v : V) S.Add(v * P.K); FSlateDrawElement::MakeLines(P.O, P.L++, P.G.ToPaintGeometry(), S, ESlateDrawEffect::None, C, true, W * P.K); }
void SMirageHud::Star(FP& P, FVector2f C, float R, FLinearColor Col) const { TArray<FVector2f> V; V.Add(C); for (int32 i = 0; i <= 10; ++i) { const float a = FMath::DegreesToRadians(-90.f + i * 36), r = i % 2 ? R * .45f : R; V.Add(C + FVector2f(FMath::Cos(a), FMath::Sin(a)) * r); } Poly(P, V, Col); }

/** World is in cm; Scale is pixels per cm; Yaw turns the map so that "up" is where the camera looks. */
void SMirageHud::Map(FP& P, FVector2f C, float R, FVector2D W, float Sc, float Yaw, bool bRound, FVector2f Half) const
{
	if (!MapB.GetResourceObject()) return; const float a = FMath::DegreesToRadians(-Yaw - 90); const float ca = FMath::Cos(a), sa = FMath::Sin(a); TArray<FSlateVertex> X; TArray<SlateIndex> I; const FSlateRenderTransform T = P.G.ToPaintGeometry().GetAccumulatedRenderTransform();
	auto Uv = [&](FVector2f D) { const FVector2f Q = D / Sc; const float x = Q.X * ca + Q.Y * sa + W.X, y = -Q.X * sa + Q.Y * ca + W.Y; return FVector2f((x / 100 + 2000) / 4000, (y / 100 + 2550) / 4000); }; auto V = [&](FVector2f D) { X.Add(FSlateVertex::Make<ESlateVertexRounding::Disabled>(T, (C + D) * P.K, Uv(D), FColor(255, 255, 255, 244))); };
	V(FVector2f(0, 0)); const int32 N = bRound ? 64 : 4; for (int32 i = 0; i <= N; ++i) { if (bRound) { const float t = 2 * PI * i / N; V(FVector2f(FMath::Cos(t), FMath::Sin(t)) * R); } else { static const FVector2f Q[] = { {-1, -1}, {1, -1}, {1, 1}, {-1, 1}, {-1, -1} }; V(Q[i] * Half); } if (i) { I.Add(0); I.Add(i); I.Add(i + 1); } } FSlateDrawElement::MakeCustomVerts(P.O, P.L++, FSlateApplication::Get().GetRenderer()->GetResourceHandle(MapB), X, I, nullptr, 0, 0);
}
static FVector2f OnMap(FVector2D Q, FVector2D W, float Sc, float Yaw) { const float a = FMath::DegreesToRadians(-Yaw - 90), ca = FMath::Cos(a), sa = FMath::Sin(a); const FVector2D D = Q - W; return FVector2f(D.X * ca - D.Y * sa, D.X * sa + D.Y * ca) * Sc; }

void SMirageHud::Mini(FP& P, FVector2f Sz) const
{
	const AMirageHuman* H = PC->Hero; const AMirageStory* St = AMirageStory::Get(PC.Get()); const AMirageLaw* Lw = AMirageLaw::Get(PC.Get()); const float R = 128; const FVector2f C(48 + R, Sz.Y - 48 - R); const FVector W3 = H->Car ? H->Car->GetActorLocation() : H->GetActorLocation(); const FVector2D W(W3.X, W3.Y); FVector Vp; FRotator Vr; PC->GetPlayerViewPoint(Vp, Vr); const float Yaw = Vr.Yaw; const float Sp = H->Car ? FMath::Abs(H->Car->Speed()) : 0; const float Sc = FMath::Lerp(.0118f, .0068f, FMath::Clamp(Sp / 5000, 0.f, 1.f));
	Arc(P, C, 0, R + 9, 0, 360, A_(Dark, .55f)); Map(P, C, R, W, Sc, Yaw, true, FVector2f(R, R)); auto Clip = [&](FVector2f D, float M) { const float L = D.Size(); return L > R - M ? D * ((R - M) / L) : D; };
	{ TArray<FVector2f> Q; for (const FVector& X : PC->Route) { FVector2f D = OnMap(FVector2D(X.X, X.Y), W, Sc, Yaw); if (D.Size() > R - 2) { if (Q.Num()) { const FVector2f a = Q.Last() - C; FVector2f b = D; for (int32 i = 0; i < 12; ++i) { const FVector2f m = (a + b) * .5f; if (m.Size() > R - 2) b = m; else break; } Q.Add(C + Clip(b, 2)); break; } continue; } Q.Add(C + D); } Line(P, Q, 5.5f, A_(Sand, .95f)); }
	auto Dot = [&](const FVector& X, float r, FLinearColor Co, bool bEdge) { FVector2f D = OnMap(FVector2D(X.X, X.Y), W, Sc, Yaw); if (!bEdge && D.Size() > R - r) return; D = Clip(D, r + 1); Arc(P, C + D, 0, r + 1.6f, 0, 360, A_(Dark, .8f)); Arc(P, C + D, 0, r, 0, 360, Co); };
	const float Bl = FMath::Frac(PC->GetWorld()->GetTimeSeconds() * 1.6f) < .5f ? 1 : 0; if (Lw->Stars() > 0) for (auto& X : Lw->CopCars) if (IsValid(X) && !X->bWreck) Dot(X->GetActorLocation(), 5.5f, Bl > .5f ? FLinearColor(1, .1f, .08f) : FLinearColor(.12f, .4f, 1), false); if (Lw->Stars() > 0) for (auto& X : Lw->Cops) if (IsValid(X) && !X->bDead) Dot(X->GetActorLocation(), 3.6f, FLinearColor(.2f, .5f, 1), false); for (auto& X : St->Foes) if (IsValid(X) && !X->bDead) Dot(X->GetActorLocation(), 4.2f, FLinearColor(1, .12f, .08f), true);
	for (int32 i = 0; i < St->TideP.Num(); ++i) if (!(St->Save->Tides & (1 << i))) Dot(St->TideP[i], 4.5f, Sea, false); const FVector T = St->Target(); if (!T.IsZero()) Dot(T, 7.5f, St->Running() ? Sand : Coral, true);
	{ const float Hd = (H->Car ? H->Car->GetActorRotation().Yaw : H->GetActorRotation().Yaw) - Yaw - 90; const float a = FMath::DegreesToRadians(Hd); auto Pt = [&](float r, float o) { return C + FVector2f(FMath::Cos(a + o), FMath::Sin(a + o)) * r; }; Poly(P, { C, Pt(14, 0), Pt(13, 2.5f), C - FVector2f(FMath::Cos(a), FMath::Sin(a)) * 4, Pt(13, -2.5f), Pt(14, 0) }, Dark); Poly(P, { C, Pt(11, 0), Pt(10, 2.5f), C - FVector2f(FMath::Cos(a), FMath::Sin(a)) * 3, Pt(10, -2.5f), Pt(11, 0) }, FLinearColor::White); }
	const float Na = FMath::DegreesToRadians(-90 - Yaw - 90); const FVector2f Np = C + FVector2f(FMath::Cos(Na), FMath::Sin(Na)) * (R + 1); Arc(P, Np, 0, 11, 0, 360, Dark); Text(P, TEXT("北"), Np - FVector2f(0, 9), 14, Ink, .5f);
	const float Hp = FMath::Clamp(H->Health / 100, 0.f, 1.f); Arc(P, C, R + 5, R + 11, 100, 260, A_(Dark, .75f)); Arc(P, C, R + 5, R + 11, 100, 100 + 160 * Hp, Hp < .3f ? (Bl > .5f ? Coral : A_(Coral, .5f)) : FLinearColor(.40f, .88f, .52f)); if (H->Armor > 0) Arc(P, C, R + 13, R + 16, 100, 100 + 160 * H->Armor / 100, FLinearColor(.35f, .65f, 1)); if (H->Car) { const float Ch = FMath::Clamp(H->Car->Health / 100, 0.f, 1.f); Arc(P, C, R + 5, R + 11, 80, -80, A_(Dark, .75f)); Arc(P, C, R + 5, R + 11, 80, 80 - 160 * Ch, Ch < .35f ? Coral : Sand); }
}
void SMirageHud::Vitals(FP& P, FVector2f Sz) const
{
	const AMirageHuman* H = PC->Hero; const AMirageStory* St = AMirageStory::Get(PC.Get()); const AMirageLaw* L = AMirageLaw::Get(PC.Get()); const AMirageCity* C = AMirageCity::Get(PC.Get()); const float X = Sz.X - 52; float Y = 40; const int32 S = L->Stars();
	if (S > 0) { const bool bHide = !L->bSeen && L->Unseen > .6f; const float Bl = bHide ? (FMath::Frac(PC->GetWorld()->GetTimeSeconds() * 2) < .5f ? .25f : .9f) : 1; for (int32 i = 0; i < 5; ++i) Star(P, FVector2f(X - 14 - (4 - i) * 38, Y + 16), 17, i < S ? A_(Sand, Bl) : FLinearColor(0, .01f, .015f, .38f)); Y += 46; if (bHide) { const float W = 186, F = 1 - L->Unseen / L->EscapeTime(); Rect(P, FVector2f(X - W, Y), FVector2f(W, 5), A_(Dark, .7f)); Rect(P, FVector2f(X - W * F, Y), FVector2f(W * F, 5), Sand); Y += 14; } }
	Text(P, FString::Printf(TEXT("¥ %s"), *FText::AsNumber(St->Save->Money).ToString()), FVector2f(X, Y), 34, FLinearColor(.55f, .95f, .70f), 1); Y += 44; Text(P, C->ClockText() + (C->Rain > .15f ? TEXT("　雨") : C->Night > .5f ? TEXT("　夜") : TEXT("")), FVector2f(X, Y), 22, A_(Ink, .9f), 1, false); Y += 36;
	if (!H->Car && H->Gun != EGun::Fists) { const int32 G = int32(H->Gun); const FString A = FString::FromInt(H->Mag[G]), B = FString::Printf(TEXT(" / %d"), H->Ammo[G]); const float W = Measure(P, B, 20, false).X; Text(P, B, FVector2f(X, Y + 13), 20, A_(Ink, .7f), 1, false); Text(P, A, FVector2f(X - W, Y), 36, H->Mag[G] < 4 ? Coral : Ink, 1); Y += 42; Text(P, H->ReloadT > 0 ? TEXT("换弹中") : H->Gun == EGun::Pistol ? TEXT("手枪") : TEXT("步枪"), FVector2f(X, Y), 17, A_(Ink, .65f), 1, false); }
	if (L->Bust > .05f && !L->bBusted) { const FVector2f Q(Sz.X * .5f, Sz.Y * .66f); Text(P, TEXT("快要被捕了，动起来！"), Q, 24, Coral, .5f); Rect(P, Q + FVector2f(-120, 38), FVector2f(240, 6), A_(Dark, .7f)); Rect(P, Q + FVector2f(-120, 38), FVector2f(240 * FMath::Min(1.f, L->Bust / 1.6f), 6), Coral); }
}
void SMirageHud::CarPanel(FP& P, FVector2f Sz) const
{
	const AMirageCar* C = PC->Hero->Car; if (!C) return; const FVector2f O(Sz.X - 160, Sz.Y - 150); const float R = 96, K = FMath::Abs(C->Speed()) * .036f, Rp = FMath::Clamp(C->Rpm, 0.f, 1.f); Arc(P, O, 0, R + 10, 0, 360, A_(Dark, .42f)); Arc(P, O, R - 7, R, 135, 405, FLinearColor(1, 1, 1, .13f)); Arc(P, O, R - 7, R, 135, 135 + 270 * Rp, Rp > .86f ? Coral : Sea); for (int32 i = 0; i <= 8; ++i) { const float a = FMath::DegreesToRadians(135 + i * 33.75f); const FVector2f D(FMath::Cos(a), FMath::Sin(a)); Line(P, { O + D * (R - 20), O + D * (R - 11) }, 2, i > 6 ? Coral : A_(Ink, .7f)); }
	Text(P, FString::FromInt(FMath::RoundToInt(K)), O + FVector2f(0, -42), 58, Ink, .5f); Text(P, TEXT("km/h"), O + FVector2f(0, 24), 16, A_(Ink, .65f), .5f, false); Text(P, C->Speed() < -60 ? TEXT("R") : FString::FromInt(C->Gear), O + FVector2f(0, 48), 26, Sand, .5f); if (PC->ShowCar > 0) Text(P, C->Spec().Title, FVector2f(Sz.X - 52, Sz.Y - 312), 28, A_(Ink, FMath::Min(1.f, PC->ShowCar)), 1);
	if (PC->ShowRadio > 0) if (const AMirageRadio* Ra = AMirageRadio::Get(PC.Get())) { const float A = FMath::Min(1.f, PC->ShowRadio); Text(P, Ra->Stations()[Ra->Station], FVector2f(Sz.X * .5f, 96), 26, A_(Ink, A), .5f); Text(P, TEXT("Q / E 换台"), FVector2f(Sz.X * .5f, 134), 16, A_(Ink, A * .6f), .5f, false); }
}
void SMirageHud::Story(FP& P, FVector2f Sz) const
{
	const AMirageStory* S = AMirageStory::Get(PC.Get()); const float Cx = Sz.X * .5f; if (!S->Line.IsEmpty()) { const FString N = S->Speaker + TEXT("："); const float Nw = Measure(P, N, 27).X, Lw = Measure(P, S->Line, 27, false).X; const float X = Cx - (Nw + Lw) * .5f, Y = Sz.Y - 132; Text(P, N, FVector2f(X, Y), 27, S->Speaker == TEXT("程野") ? Sea : Sand); Text(P, S->Line, FVector2f(X + Nw, Y), 27, Ink, 0, false); }
	const FString G = S->Goal(); if (!G.IsEmpty() && !PC->bMap) { Text(P, G, FVector2f(Cx, Sz.Y - 88), 23, A_(Sand, .95f), .5f, false); if (S->Timer > 0) { const int32 T = FMath::CeilToInt(S->Timer); Text(P, FString::Printf(TEXT("%d:%02d"), T / 60, T % 60), FVector2f(Cx, 34), 44, T < 20 ? Coral : Ink, .5f); } }
	if (S->HintT > 0) { const float A = FMath::Min(1.f, S->HintT); const float W = Measure(P, S->Hint, 21, false).X; Rect(P, FVector2f(48, 44), FVector2f(4, 34), A_(Sea, A)); Rect(P, FVector2f(52, 44), FVector2f(W + 34, 34), A_(Dark, .6f * A)); Text(P, S->Hint, FVector2f(68, 47), 21, A_(Ink, A), 0, false); }
	if (S->BigT > 0) { const float A = FMath::Clamp(S->BigT / .8f, 0.f, 1.f); const float Y = Sz.Y * .30f; Text(P, S->Big, FVector2f(Cx, Y), 92, A_(S->BigC, A), .5f, true, 160); Rect(P, FVector2f(Cx - 60, Y + 126), FVector2f(120, 3), A_(S->BigC, A)); Text(P, S->Small, FVector2f(Cx, Y + 144), 28, A_(Ink, A), .5f, false); }
	if (!PC->Prompt.IsEmpty() && !PC->bMap) { const float W = Measure(P, PC->Prompt, 24).X; Rect(P, FVector2f(Cx - W / 2 - 18, Sz.Y * .74f), FVector2f(W + 36, 42), A_(Dark, .62f)); Text(P, PC->Prompt, FVector2f(Cx, Sz.Y * .74f + 5), 24, Ink, .5f); }
}
void SMirageHud::Cross(FP& P, FVector2f Sz) const
{
	const AMirageHuman* H = PC->Hero; if (H->Car || H->Gun == EGun::Fists || H->bDead) return; const FVector2f C = Sz * .5f; if (!H->bAiming) { Arc(P, C, 0, 2, 0, 360, A_(Ink, .7f)); return; } const float g = 6 + PC->Spread; const FLinearColor Q = PC->HitMark > 0 ? Coral : Ink; for (int32 i = 0; i < 4; ++i) { const float a = i * PI / 2; const FVector2f D(FMath::Cos(a), FMath::Sin(a)); Line(P, { C + D * g, C + D * (g + 9) }, 2.2f, Q); } Arc(P, C, 0, 1.6f, 0, 360, Q); if (PC->HitMark > 0) for (int32 i = 0; i < 4; ++i) { const float a = PI / 4 + i * PI / 2; const FVector2f D(FMath::Cos(a), FMath::Sin(a)); Line(P, { C + D * 11, C + D * 20 }, 2.5f, Coral); }
}
void SMirageHud::BigMap(FP& P, FVector2f Sz) const
{
	const AMirageHuman* H = PC->Hero; const AMirageStory* S = AMirageStory::Get(PC.Get()); Rect(P, FVector2f(0, 0), Sz, FLinearColor(.006f, .014f, .02f, .97f)); const FVector2f C(Sz.X * .5f, Sz.Y * .5f + 14); const float Sc = 940.f / 330000.f; const FVector2D W(0, -55000); Map(P, C, 0, W, Sc, -90, false, FVector2f(FMath::Min(Sz.X * .5f - 40, 560.f), 478)); auto At = [&](const FVector& X) { return C + OnMap(FVector2D(X.X, X.Y), W, Sc, -90); };
	TArray<FVector2f> Q; for (const FVector& X : PC->Route) Q.Add(At(X)); Line(P, Q, 5, Sand); for (int32 i = 0; i < S->TideP.Num(); ++i) if (S->Save->Tides & (1 << i)) Arc(P, At(S->TideP[i]), 0, 5, 0, 360, A_(Sea, .4f)); const FVector T = S->Target(); if (!T.IsZero()) { Arc(P, At(T), 0, 11, 0, 360, Dark); Arc(P, At(T), 0, 9, 0, 360, S->Running() ? Sand : Coral); }
	const AMirageCity* Ct = AMirageCity::Get(PC.Get()); struct FN { const TCHAR* K; const TCHAR* N; }; for (const FN& N : { FN{ TEXT("plaza"), TEXT("金湾区") }, FN{ TEXT("park"), TEXT("山城") }, FN{ TEXT("port"), TEXT("西港") }, FN{ TEXT("pier"), TEXT("珊瑚滩") }, FN{ TEXT("top"), TEXT("观潮山") }, FN{ TEXT("lighthouse"), TEXT("东岬") } }) if (const FVector* V = Ct->Places.Find(N.K)) Text(P, N.N, At(*V) + FVector2f(0, 14), 22, Ink, .5f);
	const FVector2f M = At(H->Car ? H->Car->GetActorLocation() : H->GetActorLocation()); Arc(P, M, 0, 9, 0, 360, Dark); Arc(P, M, 0, 7, 0, 360, FLinearColor::White); Text(P, TEXT("蜃港"), FVector2f(64, 44), 60, Ink, 0, true, 120); Text(P, FString::Printf(TEXT("潮汐匣 %d / 12"), FMath::CountBits(uint64(S->Save->Tides))), FVector2f(66, 124), 22, Sea, 0, false); Text(P, TEXT("M 关闭地图"), FVector2f(Sz.X - 64, Sz.Y - 64), 20, A_(Ink, .7f), 1, false);
}
void SMirageHud::Menu(FP& P, FVector2f Sz) const
{
	const bool M = PC->bMenu; if (!M) Rect(P, FVector2f(0, 0), Sz, FLinearColor(.004f, .010f, .015f, .62f)); const float X = 120; const int32 N = 120; for (int32 i = 0; i < N; ++i) Rect(P, FVector2f(i * 6.2f, 0), FVector2f(6.2f, Sz.Y), FLinearColor(.004f, .012f, .018f, .72f * FMath::Square(1 - float(i) / N))); const float Y = Sz.Y * .20f; Text(P, TEXT("蜃港"), FVector2f(X, Y), 168, Ink, 0, true, 90); Text(P, TEXT("MIRAGE HARBOR"), FVector2f(X + 8, Y + 214), 30, Coral, 0, true, 520); Rect(P, FVector2f(X + 6, Y + 268), FVector2f(84, 4), Sea);
	const TArray<FString> L = PC->MenuItems(); for (int32 i = 0; i < L.Num(); ++i) { const bool S = i == PC->Sel; const float Yi = Y + 318 + i * 56; if (S) Rect(P, FVector2f(X - 26, Yi + 8), FVector2f(6, 28), Coral); Text(P, L[i], FVector2f(X + (S ? 6 : 0), Yi), S ? 32 : 28, S ? Ink : A_(Ink, .55f), 0, S); }
	Text(P, TEXT("↑↓ 选择　←→ 调整　回车 确定"), FVector2f(X, Sz.Y - 78), 18, A_(Ink, .5f), 0, false); const TCHAR* K[] = { TEXT("WASD　移动 / 驾驶"), TEXT("Shift　跑　　空格　跳 / 手刹"), TEXT("F　上下车　　H　喇叭　　Q E　换台"), TEXT("右键　瞄准　　左键　射击 / 出拳"), TEXT("1 2 3　武器　　R　换弹"), TEXT("M　地图　　V　镜头　　T Y　时间 天气") }; for (int32 i = 0; i < 6; ++i) Text(P, K[i], FVector2f(Sz.X - 90, Sz.Y - 250 + i * 32), 18, A_(Ink, .68f), 1, false);
}

int32 SMirageHud::OnPaint(const FPaintArgs&, const FGeometry& G, const FSlateRect&, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle&, bool) const
{
	if (!PC.IsValid() || !PC->Hero || !AMirageStory::Get(PC.Get())) return Layer; const FVector2f Px = FVector2f(G.GetLocalSize()); if (Px.Y < 10) return Layer; FP P{ G, Out, Layer, Px.Y / 1080.f }; const FVector2f Sz = Px / P.K; if (PC->bMenu || PC->bPause) { if (PC->bMenu && PC->Fade > .01f) Rect(P, FVector2f(0, 0), Sz, FLinearColor(0, .004f, .008f, PC->Fade)); Menu(P, Sz); return Layer + 1; }
	if (FMirageFX::HurtFlash > .01f || PC->Hero->Health < 30) { const float A = FMath::Max(FMirageFX::HurtFlash * .5f, PC->Hero->Health < 30 && !PC->Hero->bDead ? .22f : 0.f); for (int32 i = 0; i < 9; ++i) { const float w = 34, a = A * FMath::Square(1 - i / 9.f) * .7f; const FLinearColor C(.55f, .02f, .01f, a); Rect(P, FVector2f(i * w, 0), FVector2f(w, Sz.Y), C); Rect(P, FVector2f(Sz.X - (i + 1) * w, 0), FVector2f(w, Sz.Y), C); } }
	if (PC->bMap) BigMap(P, Sz); else { Mini(P, Sz); Vitals(P, Sz); CarPanel(P, Sz); Cross(P, Sz); } Story(P, Sz); if (PC->Fade > .01f) { Rect(P, FVector2f(0, 0), Sz, FLinearColor(0, .004f, .008f, PC->Fade)); if (AMirageStory::Get(PC.Get())->BigT > 0) Story(P, Sz); } return Layer + 1;
}

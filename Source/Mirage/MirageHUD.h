#pragma once
#include "CoreMinimal.h"
#include "Styling/SlateBrush.h"
#include "Widgets/SLeafWidget.h"

class AMiragePC;

/** The whole interface, painted by hand: minimap, vitals, speedometer, subtitles, map and menus. */
class SMirageHud : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SMirageHud) {} SLATE_ARGUMENT(AMiragePC*, PC) SLATE_END_ARGS()
	void Construct(const FArguments& A);
	virtual int32 OnPaint(const FPaintArgs& Args, const FGeometry& G, const FSlateRect& Cull, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle& Style, bool bEnabled) const override;
	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(1920, 1080); }
private:
	TWeakObjectPtr<AMiragePC> PC; FSlateBrush MapB; mutable FSlateBrush White;
	struct FP { const FGeometry& G; FSlateWindowElementList& O; int32& L; float K; };          // K scales a 1080p layout
	void Text(FP& P, const FString& S, FVector2f At, float Size, FLinearColor C, float Ax = 0, bool bBold = true, float Track = 0) const;
	FVector2f Measure(const FP& P, const FString& S, float Size, bool bBold = true, float Track = 0) const;
	void Rect(FP& P, FVector2f A, FVector2f S, FLinearColor C) const;
	void Poly(FP& P, const TArray<FVector2f>& V, FLinearColor C) const;
	void Arc(FP& P, FVector2f C, float R0, float R1, float A0, float A1, FLinearColor Col) const;
	void Line(FP& P, const TArray<FVector2f>& V, float W, FLinearColor C) const;
	void Map(FP& P, FVector2f C, float R, FVector2D World, float Scale, float Yaw, bool bRound, FVector2f Half) const;
	void Mini(FP& P, FVector2f Sz) const; void Vitals(FP& P, FVector2f Sz) const; void CarPanel(FP& P, FVector2f Sz) const; void Story(FP& P, FVector2f Sz) const; void Cross(FP& P, FVector2f Sz) const; void BigMap(FP& P, FVector2f Sz) const; void Menu(FP& P, FVector2f Sz) const; void Star(FP& P, FVector2f C, float R, FLinearColor Col) const;
};

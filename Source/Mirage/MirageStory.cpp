#include "MirageStory.h"
#include "MirageAudio.h"
#include "MirageCar.h"
#include "MirageCity.h"
#include "MirageHuman.h"
#include "MirageLaw.h"
#include "MiragePC.h"
#include "Components/BoxComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"

#define L_(S, T) TPair<FString, FString>(TEXT(S), TEXT(T))
AMirageStory::AMirageStory() { PrimaryActorTick.bCanEverTick = true; RootComponent = CreateDefaultSubobject<USceneComponent>("Root"); }
AMirageStory* AMirageStory::Get(const UObject* O) { static TWeakObjectPtr<AMirageStory> C; UWorld* W = O ? O->GetWorld() : nullptr; if (C.IsValid() && C->GetWorld() == W) return C.Get(); if (W) for (TActorIterator<AMirageStory> It(W); It; ++It) { C = *It; return *It; } return nullptr; }
void AMirageStory::Store() { if (const AMirageCity* C = AMirageCity::Get(this)) Save->Hour = C->Hour; UGameplayStatics::SaveGameToSlot(Save, TEXT("Mirage"), 0); }
FVector AMirageStory::Road(const FVector& P, float* Yaw) const { const AMirageCity* C = AMirageCity::Get(this); float S, D; const int32 E = C->NearestEdge(P, S, D); if (E < 0) return P; if (Yaw) *Yaw = C->Edges[E].Dir(S).Rotation().Yaw; return C->Edges[E].Lane(S, 0, 1); }

void AMirageStory::BeginPlay()
{
	Super::BeginPlay(); Save = Cast<UMirageSave>(UGameplayStatics::LoadGameFromSlot(TEXT("Mirage"), 0)); if (!Save) Save = Cast<UMirageSave>(UGameplayStatics::CreateSaveGameObject(UMirageSave::StaticClass()));
	const AMirageCity* C = AMirageCity::Get(this); auto Pl = [C](const TCHAR* N) { const FVector* V = C->Places.Find(N); return V ? *V : FVector::ZeroVector; }; const FVector Plaza = Pl(TEXT("plaza")), Park = Pl(TEXT("park")), Top = Pl(TEXT("top")), Light = Pl(TEXT("lighthouse")), Pier = Pl(TEXT("pier")), Port = Pl(TEXT("port"));
	auto Mk = [&](const TCHAR* N) { UStaticMeshComponent* M = NewObject<UStaticMeshComponent>(this); M->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/Mirage/Meshes/fx/%s.%s"), N, N), nullptr, LOAD_NoWarn | LOAD_Quiet)); M->SetupAttachment(RootComponent); M->SetCollisionEnabled(ECollisionEnabled::NoCollision); M->SetCastShadow(false); M->SetVisibility(false); M->RegisterComponent(); return M; };
	Beam = Mk(TEXT("SM_FXBeam")); Item = Mk(TEXT("SM_FXCase"));
	for (const FVector& P : { Plaza + FVector(1500, 0, 0), Park + FVector(-1200, 900, 0), Top + FVector(-700, -1700, 0), Light + FVector(900, 700, 0), Port + FVector(1500, 300, 0), Pier + FVector(-4200, 1500, 0), FVector(-61000, 21000, 6000), FVector(61000, 21000, 6000), FVector(0, -89600, 9000), FVector(-45000, -78000, 9000), FVector(52000, -61000, 9000), FVector(3000, -99900, 9000) }) { FVector G = P; C->GroundAt(P + FVector(0, 0, 600), G); TideP.Add(G + FVector(0, 0, 70)); UStaticMeshComponent* M = Mk(TEXT("SM_FXTide")); M->SetWorldLocation(TideP.Last()); M->SetVisibility(!(Save->Tides & (1 << (TideP.Num() - 1)))); TideC.Add(M); }

	const FVector S0 = Road(Plaza), S1 = Road(Park), S2 = Road(Pier + FVector(4000, -2000, 0)), S3 = Road(Plaza + FVector(9000, -16000, 2000)), S4 = Road(Top);
	Missions.Add({ TEXT("末班快递"), TEXT("老鲛"), S0, 600, [=, this](TArray<FStep>& T)
	{
		T.Add({ EStep::Talk, TEXT("听老鲛交代"), S0, 0, 0, { L_("老鲛", "程野，今晚最后一单。箱子别问，别摇，别打开。"), L_("程野", "送到哪？"), L_("老鲛", "东岬灯塔。涨潮之前到，过了点，那边就不认账了。") } });
		T.Add({ EStep::EnterCar, TEXT("坐上停在路边的蝠鲼跑车"), FVector::ZeroVector, 0, 0, {}, [=, this]() { float Y; const FVector P = Road(Plaza + FVector(1500, 1200, 0), &Y); TargetCar = MissionCar("Coupe", P, Y, FLinearColor(.012f, .20f, .22f)); } });
		T.Add({ EStep::GoCar, TEXT("赶在涨潮前把箱子送到东岬灯塔"), Road(Light), 1100, 165, { L_("程野", "滨海大道一路向东，绕过海滩就到。"), } });
		T.Add({ EStep::Talk, TEXT("交货"), Road(Light), 0, 0, { L_("阿灯", "你就是送货的？箱子里的东西……它在响。"), L_("程野", "我只管送，不管响。"), L_("阿灯", "留个号码吧。以后你会想知道里面是什么的。") } });
	} });
	Missions.Add({ TEXT("潮水会说话"), TEXT("阿灯"), S1, 1100, [=, this](TArray<FStep>& T)
	{
		T.Add({ EStep::Talk, TEXT("听阿灯解释"), S1, 0, 0, { L_("阿灯", "箱子里是一枚潮汐仪。有人想用它算出整座岛什么时候会断电。"), L_("阿灯", "另外半套在西港的货柜区，被一伙叫「黑帆」的人看着。"), L_("程野", "看着的意思是？"), L_("阿灯", "带枪的意思。") } });
		T.Add({ EStep::Go, TEXT("前往西港货柜区"), Port, 3200, 0, {} });
		T.Add({ EStep::Kill, TEXT("解决黑帆的看守"), Port, 0, 0, { L_("黑帆", "谁放你进来的？关灯，动手！") }, [=, this]() { for (int32 i = 0; i < 6; ++i) Foe(Port + FVector(FMath::Cos(i * 1.05f) * 1500, FMath::Sin(i * 1.05f) * 1300, 0), i == 0); } });
		T.Add({ EStep::Pick, TEXT("取走另外半套潮汐仪"), Port, 200, 0, {} });
		T.Add({ EStep::Lose, TEXT("港警来了，甩掉他们"), FVector::ZeroVector, 0, 0, { L_("程野", "东西到手。谁报的警？") }, [=, this]() { if (AMirageLaw* L = AMirageLaw::Get(this)) { L->Heat = FMath::Max(L->Heat, 2.f); L->LastSeen = PC->Hero->GetActorLocation(); L->Unseen = 0; } } });
		T.Add({ EStep::Go, TEXT("把潮汐仪带回山城公园"), S1, 900, 0, {} });
	} });
	Missions.Add({ TEXT("夜车追白货"), TEXT("老鲛"), S2, 1500, [=, this](TArray<FStep>& T)
	{
		T.Add({ EStep::Talk, TEXT("听老鲛交代"), S2, 0, 0, { L_("老鲛", "黑帆把校准盘装上了一辆白色货车，正沿着山城往北开。"), L_("程野", "要活的还是要货？"), L_("老鲛", "要货。车别心疼，不是我的。") } });
		T.Add({ EStep::Wreck, TEXT("追上白色货车，把它撞停"), FVector::ZeroVector, 0, 240, { L_("程野", "看到它了。") }, [=, this]() { float Y; const FVector P = Road(FVector(43000, -56000, 1500), &Y); TargetCar = MissionCar("Van", P, Y, FLinearColor(.80f, .80f, .78f)); if (TargetCar) { TargetCar->SetMode(ECarMode::Physics); TargetCar->Health = 120; } } });
		T.Add({ EStep::Pick, TEXT("捡起校准盘"), FVector(1, 1, 1), 220, 0, {} });
		T.Add({ EStep::Go, TEXT("把校准盘送到中央广场"), S0, 900, 0, { L_("老鲛", "干净利落。广场见。") } });
	} });
	Missions.Add({ TEXT("山顶的信号"), TEXT("阿灯"), S3, 2200, [=, this](TArray<FStep>& T)
	{
		T.Add({ EStep::Talk, TEXT("听阿灯解释"), S3, 0, 0, { L_("阿灯", "潮汐仪拼好了，只差一座够高的天线。山顶天文台。"), L_("程野", "黑帆也会听见信号吧。"), L_("阿灯", "会。所以我给你带了把长的。") } });
		T.Add({ EStep::Go, TEXT("开盘山路上天文台"), Road(Top), 1500, 0, {}, [=, this]() { Save->bRifle = true; PC->Hero->Ammo[2] += 120; Tip(TEXT("获得步枪，按 3 切换")); } });
		T.Add({ EStep::Survive, TEXT("守住天线，直到信号发完"), Top, 5200, 75, { L_("阿灯", "开始发送。七十五秒，别让他们靠近！") }, [=, this]() { WaveN = 0; } });
		T.Add({ EStep::Lose, TEXT("半座城都听见了，甩掉警察"), FVector::ZeroVector, 0, 0, { L_("阿灯", "发完了。整座岛的灯会在明晚同时熄灭，除非有人把它送过桥。") }, [=, this]() { if (AMirageLaw* L = AMirageLaw::Get(this)) { L->Heat = FMath::Max(L->Heat, 3.f); L->LastSeen = PC->Hero->GetActorLocation(); L->Unseen = 0; } } });
	} });
	const FVector Br = FVector(-54500, 25000, 3000);
	Missions.Add({ TEXT("跨过蜃楼"), TEXT("老鲛"), S0, 5000, [=, this](TArray<FStep>& T)
	{
		T.Add({ EStep::Talk, TEXT("最后一单"), S0, 0, 0, { L_("老鲛", "我骗了你。第一只箱子，本来就是要让全岛断电的。"), L_("程野", "那现在呢？"), L_("老鲛", "现在我想看看，灯亮着的蜃港是什么样子。把它送到东岬，插回灯塔。") } });
		T.Add({ EStep::EnterCar, TEXT("坐上蝠鲼"), FVector::ZeroVector, 0, 0, {}, [=, this]() { float Y; const FVector P = Road(Plaza + FVector(1500, 1200, 0), &Y); TargetCar = MissionCar("Coupe", P, Y, FLinearColor(.50f, .07f, .03f)); if (AMirageLaw* L = AMirageLaw::Get(this)) { L->Heat = 4; L->LastSeen = P; L->Unseen = 0; } if (AMirageCity* Ct = AMirageCity::Get(this)) { Ct->SetHour(20.6f); Ct->SetRain(1, false); Ct->WeatherTimer = 400; } } });
		T.Add({ EStep::GoCar, TEXT("冲向跨湾大桥西端"), Road(Br), 2200, 190, { L_("阿灯", "港警封了滨海大道东段，只有桥上能走！") } });
		T.Add({ EStep::GoCar, TEXT("冲过大桥，抵达东岬灯塔"), Road(Light), 1300, 110, { L_("程野", "潮水在桥下面。它真的在说话。") } });
		T.Add({ EStep::Talk, TEXT(""), Road(Light), 0, 0, { L_("阿灯", "插上了。你看。"), L_("程野", "……整座城都亮着。"), L_("阿灯", "明晚还送货吗？"), L_("程野", "送。蜃港总有没送到的东西。") }, [=, this]() { if (AMirageLaw* L = AMirageLaw::Get(this)) L->Clear(); if (AMirageCity* Ct = AMirageCity::Get(this)) Ct->SetRain(0, false); } });
	} });
}

// ------------------------------------------------------------------ helpers
AMirageHuman* AMirageStory::Foe(const FVector& P, bool bR)
{
	const AMirageCity* C = AMirageCity::Get(this); FVector G = P; C->GroundAt(P + FVector(0, 0, 300), G); FActorSpawnParameters SP; SP.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn; AMirageHuman* H = GetWorld()->SpawnActor<AMirageHuman>(AMirageHuman::StaticClass(), FTransform(G + FVector(0, 0, 100)), SP); if (!H) return nullptr;
	H->Brain = EBrain::Thug; H->Dress(FMath::RandBool() ? "M4" : "M2", 9001 + FMath::RandRange(0, 99)); H->SetGun(bR ? EGun::Rifle : EGun::Pistol); H->Health = 70; H->Enemy = PC->Hero; Foes.Add(H); return H;
}
AMirageCar* AMirageStory::MissionCar(FName M, const FVector& P, float Y, FLinearColor C)
{
	if (AMirageLaw* L = AMirageLaw::Get(this)) L->ClearAround(P, 900); AMirageCar* X = AMirageCar::Spawn(GetWorld(), AMirageCar::SpecIndex(M), FTransform(FRotator(0, Y, 0), P + FVector(0, 0, 12)), C, ECarMode::Lane); if (X) { X->bMission = true; X->bParked = true; } return X;
}
void AMirageStory::Say(const TArray<TPair<FString, FString>>& L) { Queue = L; LineT = 0; }
void AMirageStory::Banner(const FString& B, const FString& S, const FLinearColor& C, float T) { Big = B; Small = S; BigC = C; BigT = T; }
void AMirageStory::Tip(const FString& T, float D) { Hint = T; HintT = D; }
void AMirageStory::Pay(int32 M) { Save->Money = FMath::Max(0, Save->Money + M); if (M > 0) FMirageAudio::UI(this, "Cash", .6f); }
FVector AMirageStory::Target() const
{
	if (!Running()) return Missions.IsValidIndex(Save->Mission) ? Missions[Save->Mission].At : FVector::ZeroVector; if (!Steps.IsValidIndex(Step)) return FVector::ZeroVector; const FStep& S = Steps[Step];
	if (S.Kind == EStep::EnterCar || S.Kind == EStep::Wreck) return TargetCar ? TargetCar->GetActorLocation() : FVector::ZeroVector; if (S.Kind == EStep::Pick) return Item->GetComponentLocation(); if (S.Kind == EStep::Lose || S.Kind == EStep::Talk) return FVector::ZeroVector; return S.P;
}
FString AMirageStory::Goal() const { return Running() && Steps.IsValidIndex(Step) ? Steps[Step].Goal : FString(); }
void AMirageStory::Cleanup() { for (auto& F : Foes) if (F && !F->bDead) F->Destroy(); Foes.Reset(); Item->SetVisibility(false); if (TargetCar) { TargetCar->bMission = false; if (!TargetCar->Driver) TargetCar->FarT = 50; } TargetCar = nullptr; Active = -1; Steps.Reset(); Timer = 0; Queue.Reset(); }
void AMirageStory::Begin(int32 M) { if (!Missions.IsValidIndex(M)) return; Active = M; Step = -1; Steps.Reset(); Missions[M].Build(Steps); Banner(Missions[M].Name, FString::Printf(TEXT("委托人　%s"), *Missions[M].Giver), FLinearColor(1, .78f, .52f), 4.5f); FMirageAudio::UI(this, "MissionStart", .7f); NextStep(); }
void AMirageStory::NextStep()
{
	++Step; StepT = 0; Timer = 0; if (!Steps.IsValidIndex(Step)) { Pass(); return; } FStep& S = Steps[Step]; if (S.Start) S.Start(); if (S.Lines.Num()) Say(S.Lines); Timer = S.Time;
	if (S.Kind == EStep::Pick) { FVector P = S.P; if (P.X == 1) P = TargetCar ? TargetCar->GetActorLocation() + FVector(260, 0, 0) : PC->Hero->GetActorLocation(); FVector G = P; AMirageCity::Get(this)->GroundAt(P + FVector(0, 0, 200), G); Item->SetWorldLocation(G + FVector(0, 0, 55)); Item->SetVisibility(true); } else if (Step > 0) FMirageAudio::UI(this, "Tick", .5f);
}
void AMirageStory::Pass()
{
	const int32 M = Active; const int32 Py = Missions[M].Pay; Cleanup(); Pay(Py); Save->Mission = M + 1; Banner(TEXT("委托完成"), FString::Printf(TEXT("%s　＋¥%d"), *Missions[M].Name, Py), FLinearColor(.45f, .95f, .85f), 5.5f); FMirageAudio::UI(this, "MissionPass", .8f); if (AMirageRadio* R = AMirageRadio::Get(this)) R->Duck = 5; Store();
	if (Save->Mission >= Missions.Num()) Tip(TEXT("主线完成。蜃港属于你了：找齐 12 个潮汐匣，或者只是开车兜风。"), 12);
}
void AMirageStory::Fail(const FString& W) { if (!Running()) return; Cleanup(); Cool = 6; Banner(TEXT("委托失败"), W, FLinearColor(1, .32f, .26f), 5); FMirageAudio::UI(this, "MissionFail", .7f); }

void AMirageStory::Tick(float Dt)
{
	Super::Tick(Dt); if (!PC || !PC->Hero || PC->bMenu) { Beam->SetVisibility(false); return; } AMirageHuman* H = PC->Hero; const FVector P = H->Car ? H->Car->GetActorLocation() : H->GetActorLocation(); BigT -= Dt; HintT -= Dt; LineT -= Dt;
	if (LineT <= 0) { if (Queue.Num()) { Speaker = Queue[0].Key; Line = Queue[0].Value; Queue.RemoveAt(0); LineT = 1.7f + Line.Len() * .105f; if (AMirageRadio* R = AMirageRadio::Get(this)) R->Duck = LineT + .5f; FMirageAudio::UI(this, "Blip", .35f, Speaker == TEXT("程野") ? 1.1f : .85f); } else Line.Empty(); }
	for (int32 i = 0; i < TideP.Num(); ++i) if (!(Save->Tides & (1 << i))) { TideC[i]->SetWorldRotation(FRotator(0, GetWorld()->GetTimeSeconds() * 80, 0)); if (FVector::Dist(P, TideP[i]) < 260) { Save->Tides |= 1 << i; TideC[i]->SetVisibility(false); Pay(200); FMirageAudio::UI(this, "Pickup", .8f); Tip(FString::Printf(TEXT("找到潮汐匣 %d / 12"), FMath::CountBits(uint64(Save->Tides)))); Store(); } }
	const FVector T = Target(); const bool bShow = !T.IsZero() && !(Running() && (Steps[Step].Kind == EStep::Kill || Steps[Step].Kind == EStep::Survive || Steps[Step].Kind == EStep::Wreck)); Beam->SetVisibility(bShow); if (bShow) { FVector G = T; Beam->SetWorldLocation(G); const float D = FVector::Dist(P, T); Beam->SetWorldScale3D(FVector(FMath::Clamp(D / 9000, 1.f, 5.f), FMath::Clamp(D / 9000, 1.f, 5.f), 1)); }
	Cool -= Dt;
	if (!Running())
	{
		if (Cool < 0 && Missions.IsValidIndex(Save->Mission) && FVector::Dist2D(P, T) < 420 && FMath::Abs(P.Z - T.Z) < 500) { const AMirageLaw* L = AMirageLaw::Get(this); if (L && L->Stars() > 0) { if (HintT < 0) Tip(TEXT("先甩掉警察，再来接委托"), 2); } else if (!H->bDead && (!H->Car || FMath::Abs(H->Car->Speed()) < 500)) Begin(Save->Mission); } return;
	}
	if (H->bDead) return; FStep& S = Steps[Step]; StepT += Dt; if (Timer > 0 && S.Kind != EStep::Survive) { Timer -= Dt; if (Timer <= 0) { Fail(TEXT("时间到了")); return; } } if (TargetCar && TargetCar->bWreck && (S.Kind == EStep::EnterCar || S.Kind == EStep::GoCar)) { Fail(TEXT("车毁了")); return; }
	switch (S.Kind)
	{
	case EStep::Talk: if (!Queue.Num() && LineT < .25f && StepT > .5f) NextStep(); break;
	case EStep::Go: if (FVector::Dist2D(P, S.P) < S.R && FMath::Abs(P.Z - S.P.Z) < 900) NextStep(); break;
	case EStep::GoCar: if (H->Car && FVector::Dist2D(P, S.P) < S.R && FMath::Abs(P.Z - S.P.Z) < 900) NextStep(); else if (!H->Car && HintT < 0) Tip(TEXT("回到车上"), 1.5f); break;
	case EStep::EnterCar: if (H->Car && H->Car == TargetCar) NextStep(); break;
	case EStep::Kill: { bool b = Foes.Num() > 0; for (auto& F : Foes) if (F && !F->bDead) b = false; if (b) { Foes.Reset(); NextStep(); } } break;
	case EStep::Wreck:
		if (!TargetCar) { Fail(TEXT("货车不见了")); break; } if (TargetCar->Health < 45 || TargetCar->bWreck || TargetCar->bSunk) { TargetCar->Throttle = 0; TargetCar->bHand = true; TargetCar->FireT = 0; if (FMath::Abs(TargetCar->Speed()) < 220 || TargetCar->bWreck) { NextStep(); break; } } else
		{
			const AMirageCity* C = AMirageCity::Get(this); float So, D; const int32 E = C->NearestEdge(TargetCar->GetActorLocation(), So, D); if (E >= 0) { const FRoadEdge& Ed = C->Edges[E]; static int32 GoalN = -1; static float Re = 0; Re -= Dt; const int32 Cn = C->NearestNode(TargetCar->GetActorLocation()); if (GoalN < 0 || Re < 0 || Cn == GoalN) { Re = 26; float Bd = 0; for (int32 k = 0; k < 9; ++k) { const int32 n = FMath::RandRange(0, C->Nodes.Num() - 1); const float d = FVector::Dist(C->Nodes[n].P, P); if (d > Bd && d < 60000) { Bd = d; GoalN = n; } } }
				TArray<int32> Pa; const int32 Far = (TargetCar->GetActorForwardVector() | Ed.Dir(So)) > 0 ? Ed.B : Ed.A; const int32 Wy = Far == Ed.B ? 1 : -1; const float Left = Wy > 0 ? Ed.Len - So : So; FVector Tg = Ed.Lane(FMath::Clamp(So + Wy * 1100, 0.f, Ed.Len), 0, Wy); if (Left < 1300 && C->FindPath(Far, GoalN, Pa) && Pa.Num() > 1) { const int32 e2 = C->EdgeBetween(Pa[0], Pa[1]); if (e2 >= 0) { const FRoadEdge& F = C->Edges[e2]; const int32 w2 = F.A == Pa[0] ? 1 : -1; Tg = F.Lane(w2 > 0 ? FMath::Min(1500 - Left * .6f, F.Len) : FMath::Max(F.Len - 1500 + Left * .6f, 0.f), 0, w2); } }
				const float Dp = FVector::Dist(TargetCar->GetActorLocation(), P); TargetCar->AutoDrive(Tg, Dp > 14000 ? 900 : Dp > 6000 ? 1500 : 2350, Dt); if (Dp > 65000 && StepT > 8) Fail(TEXT("货车跑远了")); }
		} break;
	case EStep::Lose: if (const AMirageLaw* L = AMirageLaw::Get(this)) if (L->Stars() <= 0 && StepT > 2) NextStep(); break;
	case EStep::Survive:
		Timer -= Dt; if (FVector::Dist(P, S.P) > S.R + 4500) { Fail(TEXT("离开了天线")); break; } { int32 Al = 0; for (auto& F : Foes) if (F && !F->bDead) ++Al; if (StepT > WaveN * 15 && Al < 7 && Timer > 8) { ++WaveN; for (int32 i = 0; i < 3 + WaveN / 2; ++i) { const float a = FMath::FRand() * 6.28f; FVector G; const FVector Q = S.P + FVector(FMath::Cos(a), FMath::Sin(a), 0) * FMath::FRandRange(2300.f, 3400.f); if (AMirageCity::Get(this)->GroundAt(Q + FVector(0, 0, 2500), G)) Foe(G, i == 0 && WaveN > 1); } } } if (Timer <= 0) { for (auto& F : Foes) if (F && !F->bDead) F->Destroy(); Foes.Reset(); NextStep(); } break;
	case EStep::Pick: Item->SetWorldRotation(FRotator(0, StepT * 90, 0)); if (FVector::Dist(P, Item->GetComponentLocation()) < S.R) { Item->SetVisibility(false); FMirageAudio::UI(this, "Pickup", .8f); NextStep(); } break;
	}
}
